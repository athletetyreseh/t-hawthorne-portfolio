import {PDFDocument,StandardFonts,rgb} from 'pdf-lib'
import {regularFace,boldFace,ipsaLogo} from './report-assets.js'

// Use the full Nimbus faces so new narratives can contain glyphs absent from the sample.
function face(pdf,bold){
  const name=bold?'NimbusSans-Bold':'NimbusSans-Regular'
  const metric=pdf.embedStandardFont(bold?StandardFonts.HelveticaBold:StandardFonts.Helvetica)
  const widths=Array.from({length:224},(_,i)=>{
    const ch=i>=95&&i<128?' € ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ'[i-95]:String.fromCharCode(i+32)
    return Math.round(metric.widthOfTextAtSize(ch,1000))
  })
  const ctx=pdf.context
  const bytes=Uint8Array.from(atob(bold?boldFace:regularFace),c=>c.charCodeAt(0))
  const file=ctx.register(ctx.flateStream(bytes,{Subtype:'Type1C'}))
  const descriptor=ctx.register(ctx.obj({Type:'FontDescriptor',FontName:name,Flags:32,FontBBox:[-210,-300,1100,1050],ItalicAngle:0,Ascent:729,Descent:-219,CapHeight:729,StemV:bold?140:80,FontFile3:file}))
  const ref=ctx.register(ctx.obj({Type:'Font',Subtype:'Type1',BaseFont:name,FirstChar:32,LastChar:255,Encoding:'WinAnsiEncoding',Widths:widths,FontDescriptor:descriptor}))
  const wrapped=Object.create(metric)
  wrapped.ref=ref
  return wrapped
}
export async function reportPDF(db,site,report,brand,stamp){
  const pdf=await PDFDocument.create()
  const regular=face(pdf,false),bold=face(pdf,true)
  const number=report.reportNumber||'OW-'+report.id.slice(0,8).toUpperCase()
  const ipsa=brand.companyId==='legacy-ipsa'
  const label=brand.label||site
  const checkIn=report.form===4||report.template.endsWith('Guard check-in')
  const dar=report.form===0||report.template.endsWith('Daily activity report')
  const title=checkIn?label+' Security Guard Check In Report':dar?(site==='CityScape'?'Cityscape':label)+' DAR':report.template
  const black=rgb(0,0,0),white=rgb(1,1,1),gray=rgb(.933,.933,.933),edge=rgb(.8,.8,.8)
  let page=pdf.addPage([612,792]),y=206.1
  const clean=value=>String(value??'').replace(/[^ -~\u00a0-\u00ff–—’“”]/gu,'?')
  function text(value,x,top,font=regular,size=6.6,color=black,align=0){
    const str=clean(value)
    page.drawText(str,{x:x-align*font.widthOfTextAtSize(str,size),y:792-top,font,size,color})
  }
  function box(x,top,width,height,color){
    page.drawRectangle({x:x+.3,y:792-top-height-.3,width,height,color,borderColor:edge,borderWidth:.6})
  }
  function lines(value,width,font=regular,size=6.6){
    const result=[]
    for(let line of String(value).split(/\r?\n/)){
      line=clean(line)
      while(font.widthOfTextAtSize(line.slice(0,500),size)>width){
        let n=Math.min(500,line.length)
        while(n>1&&font.widthOfTextAtSize(line.slice(0,n),size)>width)n=Math.floor(n*.95)
        while(n<line.length&&font.widthOfTextAtSize(line.slice(0,n+1),size)<=width)n++
        n=line.lastIndexOf(' ',n-1)+1||n
        result.push(line.slice(0,n))
        line=line.slice(n)
      }
      result.push(line)
    }
    return result
  }
  function section(){
    box(28.5,y,554.4,14.4,black)
    text('Information',305.7,y+9,bold,6.6,white,.5)
    y+=14.4
  }
  function space(height){
    if(y+height>720){page=pdf.addPage([612,792]);y=28.5}
  }
  function cells(key,height){
    space(height)
    box(28.5,y,182.4,height,gray)
    box(210.9,y,372,height,white)
    const names=lines(key,166)
    names.forEach((line,i)=>text(line,38.1,y+height/2+1.8+(i-(names.length-1)/2)*9))
  }
  function row(key,value){
    const badge=['Incident Type','Location'].includes(key)
    const parts=lines(value,badge?345:353,badge?bold:regular,badge?7.2:6.6)
    while(parts.length){
      const chunk=parts.splice(0,48)
      const height=Math.max(lines(key,166).length*9+5.4,(badge?17.4:14.4)+(chunk.length-1)*9)
      cells(key,height)
      if(badge){
        const width=Math.max(...chunk.map(line=>bold.widthOfTextAtSize(line,7.2)))+9
        page.drawRectangle({x:222.3,y:792-y-height+2.4,width,height:height-4.8,color:key==='Location'?rgb(.18,.56,.72):rgb(.78,.27,.25)})
      }
      chunk.forEach((line,i)=>text(line,badge?225.9:220.5,y+(badge?10.2:9)+9*i,badge?bold:regular,badge?7.2:6.6,badge?white:black))
      y+=height
    }
  }
  const address=brand.address||(ipsa?'2700 N. Central Ave. Suite 370\nPhoenix Arizona 85004-1146\nUnited States of America (the)':'')
  const locations={CityScape:'1 E. Washington St.\nPhoenix 85004\nUnited States of America\n(the)','Block 23':'101 E Washington St\nPhoenix 85004\nUnited States of America\n(the)'}
  const location=brand.location||(ipsa&&locations[site])||''
  let top=36.3
  for(const line of lines(brand.name,275,bold,8.4)){text(line,37.5,top,bold,8.4);top+=11.4}
  for(const line of lines(address,275,regular,8.4)){text(line,37.5,top,regular,8.4);top+=11.4}
  top=Math.max(top+11.4,113.7)
  for(const line of lines(label,275,bold,8.4)){text(line,37.5,top,bold,8.4);top+=11.4}
  for(const line of lines(location,275,bold,7.2)){text(line,37.5,top,bold,7.2);top+=11.4}
  const logoData=ipsa?ipsaLogo:brand.logo
  if(logoData){
    const logo=await pdf.embedJpg(logoData)
    const dims=logo.scaleToFit(120,57)
    page.drawImage(logo,{x:582.9-dims.width,y:762.9-dims.height,...dims})
  }
  const local=new Date((Number(stamp)||Date.parse(stamp)||Date.now())-7*3600000).toISOString()
  const date=s=>String(s).replace(/^(\d{4})-(\d{2})-(\d{2})/,'$2/$3/$1')
  let meta=95.1
  const titles=lines(title,230)
  box(342.3,meta,239.4,13.2*titles.length,black)
  for(const line of titles){text(line,462,meta+8.4,regular,6.6,white,.5);meta+=13.2}
  for(const [key,value] of [['Report #',number],['Report Date',date(local.slice(0,10))],['Report Time',local.slice(11,16)],['Created By',report.owner],['Position',report.filedPosition||brand.position||''],['Client',label]]){
    const parts=lines(value,141)
    const h=13.2*parts.length
    box(342.3,meta,91.2,h,gray);box(433.5,meta,148.2,h,white)
    text(key,387.9,meta+8.4,regular,6.6,black,.5)
    for(const line of parts){text(line,579.3,meta+8.4,regular,6.6,black,1);meta+=13.2}
  }
  y=Math.max(y,meta+18.6,top+10)
  section()
  const excluded=new Set(['reportNumber','priority','severity','filedPosition','owner','site','id','state','template','authorId','submitted','updated','form','schema','evidence','Signature','Initials','revision','reportEmail'])
  const checkLabels={
    Date:'Date',Time:'Time',
    'Officer relieved or N/A':'Who did you Relieve (List the guard or N/A if you did not relieve one)',
    'Equipment working?':'Was the equipment working or not working',
    'Malfunction details':'Equipment Malfunction Details',
    'Keys and HID received?':'Did you receive keys and an HID card',
    'Keys and HID photo':'Photo of Keys and HID card Received',
    'Key count':'List how many keys are on the key ring.',
    'Replacement and damage notes':'List any damaged keys or HID cards on the set needing to be replaced.',
    'Damage photo':'Damage photo','Radio photo':'Photo of Radio Received',
    'Body camera photo':'Photo of Body Cam Received','Guard card photo':'Photo of Guard Card'
  }
  const ordered=new Set([...(checkIn?Object.keys(checkLabels):['Date & time','Incident type','Location','Description']),...Object.keys(report)])
  let photo=0,bytes=0
  const files=new Set(report.evidence||[])
  async function evidence(file){
    files.delete(file)
    if(!file.size)throw Error('Awaiting evidence')
    bytes+=file.size
    if(bytes>9000000||!/[.](jpe?g|png)$/i.test(file.name)){row(file.field,file.name+' (available in OnWatch)');return}
    const [parts]=await db.batch([db.prepare('SELECT bytes FROM ow_evidence WHERE site=? AND report=? AND file=? ORDER BY part').bind(site,report.id,file.id)])
    const buffer=new Uint8Array(file.size)
    let offset=0
    for(const part of parts.results){
      const chunk=new Uint8Array(part.bytes)
      buffer.set(chunk,offset);offset+=chunk.length
    }
    if(offset!==file.size)throw Error('Incomplete evidence')
    const image=buffer[0]===137?await pdf.embedPng(buffer):await pdf.embedJpg(buffer)
    const dims=image.scaleToFit(180,120)
    const h=dims.height+(checkIn&&file.field==='Radio photo'?61.2:8.4)
    cells(checkIn&&checkLabels[file.field]||'Upload Photo '+(++photo),h)
    page.drawImage(image,{x:220.5,y:789-y-dims.height,...dims});y+=h
  }
  for(const key of ordered){
    if(checkIn)for(const file of files)if(file.field===key)await evidence(file)
    if(checkIn&&key==='Date & time'||!checkIn&&report['Date & time']&&['Date','Time'].includes(key))continue
    const value=report[key]
    if(excluded.has(key)||typeof value==='object'||String(value).startsWith('ow-file/')||key.startsWith('Draw '))continue
    if(!value&&!(checkIn&&key==='Replacement and damage notes'))continue
    if(key==='Date & time')row('Date & Time',date(value))
    else if(key==='Incident type')row('Incident Type',String(value).replace(/ · [^·]+$/,''))
    else row(checkIn&&checkLabels[key]||key,key==='Date'?date(value):value??'')
  }
  for(const file of files)await evidence(file)
  for(const key of Object.keys(report).filter(k=>['Initials','Signature'].includes(k)||k.startsWith('Draw '))){
    if(!report[key])continue
    cells(key==='Initials'?'Sign Initials':key,51.6)
    let last
    for(const chunk of String(report[key]).split(';')){
      const [op,x,z]=chunk.split(',')
      if(!(x>=0&&x<=340&&z>=0&&z<=180)){last=null;continue}
      const point={x:220.5+x*.353,y:789-y-z*.24}
      if(last&&op==='L')page.drawLine({start:last,end:point,thickness:1.4,color:rgb(.18,.27,.65)})
      last=point
    }
    y+=51.6
  }
  const pages=pdf.getPages()
  pages.forEach((sheet,index)=>{
    page=sheet
    page.drawLine({start:{x:28.5,y:28.5},end:{x:583,y:28.5},thickness:.6,color:edge})
    text('Consolidated Report#'+number+' '+title,28.5,769.5,regular,7.8)
    text((index+1)+'/'+pages.length,583,769.5,regular,8,black,1)
  })
  return pdf.saveAsBase64()
}
