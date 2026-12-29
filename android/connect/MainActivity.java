package com.thawthorne.onwatch.connect;

import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.view.Gravity;
import android.widget.*;

public final class MainActivity extends Activity {
    private LinearLayout stack;
    private int dp(int n) {return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView text(String title,int size,boolean bold,int color) {
        TextView t=new TextView(this);
        t.setText(title); t.setTextSize(size); t.setTextColor(color);
        t.setTypeface(Typeface.create("sans-serif",bold?Typeface.BOLD:Typeface.NORMAL));
        t.setLineSpacing(dp(2),1);
        return t;
    }
    private void open(String path) {
        // Custom Tabs share the browser's first-party Cloudflare session. No keys are stored in this APK.
        Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse("https://t-hawthorne.com"+path));
        i.addCategory(Intent.CATEGORY_BROWSABLE);
        Bundle extras=new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION",null);
        i.putExtras(extras);
        i.putExtra("android.support.customtabs.extra.TOOLBAR_COLOR",0xff101010);
        try {startActivity(i);} catch(ActivityNotFoundException e) {
            Toast.makeText(this,"Enable a browser to open OnWatch.",Toast.LENGTH_LONG).show();
        }
    }
    private void choice(String title,String desc,String url,boolean primary) {
        LinearLayout line=new LinearLayout(this);
        line.setOrientation(LinearLayout.HORIZONTAL);line.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable bg=new GradientDrawable();bg.setCornerRadius(dp(16));bg.setColor(primary?0xfffafafa:0xff181818);
        line.setBackground(bg);line.setPadding(dp(20),dp(18),dp(20),dp(18));
        LinearLayout labels=new LinearLayout(this);labels.setOrientation(LinearLayout.VERTICAL);
        labels.addView(text(title,18,true,primary?Color.BLACK:Color.WHITE));
        TextView detail=text(desc,14,false,primary?0xff424242:0xffb6b6ba);detail.setPadding(0,dp(4),0,0);
        labels.addView(detail);line.addView(labels,new LinearLayout.LayoutParams(0,-2,1));
        line.addView(text(" →",22,false,primary?Color.BLACK:Color.WHITE));
        line.setFocusable(true);line.setContentDescription(title+". "+desc);line.setOnClickListener(new android.view.View.OnClickListener(){public void onClick(android.view.View v){open(url);}});
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.topMargin=dp(12);
        stack.addView(line,lp);
    }
    @Override public void onCreate(Bundle saved){
        super.onCreate(saved);
        ScrollView root=new ScrollView(this);
        stack=new LinearLayout(this);stack.setOrientation(LinearLayout.VERTICAL);
        stack.setPadding(dp(22),dp(36),dp(22),dp(32));
        root.addView(stack);root.setFitsSystemWindows(true);
        TextView heading=text("OnWatch",34,true,Color.WHITE);
        stack.addView(heading);
        TextView sub=text("CONNECT   /   T-HAWTHORNE.COM",12,true,0xff91e6bd);sub.setPadding(0,dp(5),0,dp(26));stack.addView(sub);
        choice("OnWatch","Open your team workspace","/onwatch/",true);
        choice("LifeOps","Deadlines, renewals and follow-ups","/onwatch/lifeops/",false);
        choice("Owner sign-in","Use your Cloudflare account","/private/lifeops-session",false);
        choice("Connect a site","Manage sites and Android access keys","/private/onwatch/",false);
        TextView note=text("Uses your browser for secure sign-in. This app opens the live website. Drafts and local previews stay in the original OnWatch app.",14,false,0xffb6b6ba);
        note.setPadding(0,dp(26),0,0);stack.addView(note);
        setContentView(root);
    }
}
