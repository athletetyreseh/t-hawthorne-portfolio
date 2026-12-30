import {PDFDocument,StandardFonts,rgb} from 'pdf-lib'

export async function reportPDF(db,site,report,brand,stamp){
  const pdf=await PDFDocument.create()
  const regular=await pdf.embedFont(StandardFonts.Helvetica)
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold)
  const number='OW-'+report.id.slice(0,8).toUpperCase()
  const black=rgb(0,0,0),white=rgb(1,1,1),gray=rgb(.93,.93,.93)
  let page,y
  function text(value,x,top,font=regular,size=9,color=black){
    page.drawText(String(value).replace(/[^ -~\u00a0-\u00ff–—’“”]/gu,'?'),{x,y:792-top,font,size,color})
  }
  function box(x,top,width,height,color){
    page.drawRectangle({x,y:792-top-height,width,height,color,borderColor:rgb(.8,.8,.8),borderWidth:.4})
  }
  function start(){
    page=pdf.addPage([612,792])
    y=34
    box(30,y,552,16,black)
    text(number+'   /   Information',36,y+11,bold,9,white)
    y+=16
  }
  function space(height){if(y+height>750)start()}
  function lines(value,width,font=regular){
    const result=[]
    for(const paragraph of String(value).split(/\r?\n/)){
      let line=''
      for(const char of paragraph){
        if(font.widthOfTextAtSize((line+char).replace(/[^ -~]/g,'W'),9)>width){
          const split=line.lastIndexOf(' ')+1||line.length
          result.push(line.slice(0,split))
          line=line.slice(split)
        }
        line+=char
      }
      result.push(line)
    }
    return result
  }
  function row(label,value){
    const left=lines(label,145,bold),right=lines(value,382)
    const count=Math.max(left.length,right.length)
    for(let i=0;i<count;i+=36){
      const height=10+12*Math.min(36,count-i)
      space(height)
      box(30,y,158,height,gray);box(188,y,394,height,white)
      left.slice(i,i+36).forEach((line,j)=>text(line,36,y+14+j*12,bold))
      right.slice(i,i+36).forEach((line,j)=>text(line,194,y+14+j*12))
      y+=height
    }
  }
  page=pdf.addPage([612,792])
  y=38
  for(const value of [brand.name,brand.address,brand.label,brand.location]){
    if(value)for(const line of lines(value,345,bold)){
      text(line,32,y,value===brand.name||value===brand.label?bold:regular)
      y+=12
    }
    y+=4
  }
  if(brand.logo){
    const logo=await pdf.embedJpg(brand.logo)
    const dims=logo.scaleToFit(150,68)
    page.drawImage(logo,{x:580-dims.width,y:760-dims.height,...dims})
  }
  y=Math.max(120,y)
  box(30,y,552,20,black);text(number+'   /   '+report.template.slice(0,75),36,y+14,bold,10,white);y+=20
  row('Filed',new Date(stamp).toLocaleString('en-US',{timeZone:'America/Phoenix'})+'  Phoenix')
  row('Created by',report.owner)
  if(brand.position)row('Position',brand.position)
  const excluded=new Set(['filedPosition','owner','site','id','state','template','authorId','submitted','updated','form','schema','evidence','Signature','Initials','revision','reportEmail'])
  for(const [key,value] of Object.entries(report)){
    if(excluded.has(key)||!value||typeof value==='object'||String(value).startsWith('ow-file/')||key.startsWith('Draw '))continue
    row(key,value)
  }
  let bytes=0
  for(const file of report.evidence||[]){
    if(!file.size)throw Error('Awaiting evidence')
    bytes+=file.size
    if(bytes>9000000||!/[.](jpe?g|png)$/i.test(file.name)){row(file.field,file.name+' (available in OnWatch)');continue}
    const [parts]=await db.batch([db.prepare('SELECT bytes FROM ow_evidence WHERE site=? AND report=? AND file=? ORDER BY part').bind(site,report.id,file.id)])
    const buffer=new Uint8Array(file.size)
    let offset=0
    for(const part of parts.results){
      const chunk=new Uint8Array(part.bytes)
      buffer.set(chunk,offset);offset+=chunk.length
    }
    if(offset!==file.size)throw Error('Incomplete evidence')
    const image=buffer[0]===137?await pdf.embedPng(buffer):await pdf.embedJpg(buffer)
    const dims=image.scaleToFit(380,230)
    space(dims.height+28);row('Photo',file.name)
    page.drawImage(image,{x:194,y:788-y-dims.height,...dims});y+=dims.height+6
  }
  for(const key of Object.keys(report).filter(k=>['Initials','Signature'].includes(k)||k.startsWith('Draw '))){
    if(!report[key])continue
    space(100);box(30,y,158,100,gray);text(key,36,y+14,bold)
    let last
    for(const chunk of String(report[key]).split(';')){
      const [op,x,z]=chunk.split(',')
      if(!(x>=0&&x<=340&&z>=0&&z<=180)){last=null;continue}
      const point={x:194+x*.5,y:786-y-z*.5}
      if(last&&op==='L')page.drawLine({start:last,end:point,thickness:1.4,color:rgb(.18,.27,.65)})
      last=point
    }
    y+=100
  }
  const pages=pdf.getPages()
  pages.forEach((sheet,index)=>{page=sheet;text(number,30,770);text((index+1)+' / '+pages.length,540,770)})
  return pdf.saveAsBase64()
}
