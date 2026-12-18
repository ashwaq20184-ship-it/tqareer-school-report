(function(){
'use strict';

const $w=id=>document.getElementById(id);

function val(id){return String($w(id)?.value||'').trim()}
function safeFileName(s){
  return String(s||'تقرير').replace(/[\\/:*?"<>|]+/g,'-').replace(/\s+/g,' ').trim().slice(0,60)||'تقرير';
}
function selectedType(){
  const el=$w('reportType');
  if(!el)return 'برنامج';
  if(el.value==='none')return '';
  if(el.value==='other')return val('otherReportType');
  return el.value||'برنامج';
}
function selectedTitleStyle(){
  return val('reportTitleStyle')||'execution';
}
function reportTitle(type,program){
  const title='(  '+(program||'...............................................')+'  )';
  const style=selectedTitleStyle();
  if(style==='titleOnly')return ('تقرير '+title).trim();
  if(style==='withoutExecution')return ('تقرير '+(type?type+' ':'')+title).trim();
  return ('تقرير تنفيذ '+(type?type+' ':'')+title).trim();
}
function schoolLines(){
  const v=val('schoolHeaderChoice')||'merged';
  const middle='متوسطة جميلة بنت عمر بن الخطاب بينبع البحر';
  const adult='المتوسطة الأولى للكبيرات';
  if(v==='middle')return [middle];
  if(v==='adult')return [adult];
  return [middle,adult];
}
function approvalEntities(){
  const v=val('deputyChoice')||'educational';
  const manager={label:'مديرة المدرسة',name:'حنان الغامدي'};
  if(v==='activity')return [
    {label:'رائدة النشاط',name:'سميرة السناني'},
    {label:'وكيلة الشؤون الطلابية',name:'زكية الرفاعي'},
    manager
  ];
  if(v==='student')return [{label:'وكيلة الشؤون الطلابية',name:'زكية الرفاعي'},manager];
  if(v==='school')return [{label:'وكيلة الشؤون المدرسية',name:'فاطمة مصطفى'},manager];
  if(v==='counseling')return [{label:'الإرشاد الطلابي',name:'زينب الرفاعي - وضحى القحطاني'},manager];
  if(v==='none')return [manager];
  if(v==='other')return [{label:'',name:val('otherDeputyName')||'—'},manager];
  return [{label:'وكيلة الشؤون التعليمية',name:'تهاني شبكشي'},manager];
}
function selectedEvidence(){
  return evidenceImages.map((img,i)=>({
    img,title:String(evidenceTitles[i]||'').trim()
  })).filter(item=>item.img).slice(0,12);
}
function decodeDataUrl(dataUrl){
  const m=String(dataUrl||'').match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
  if(!m)throw new Error('صيغة صورة الشاهد غير مدعومة في Word.');
  const bin=atob(m[2]),out=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
  return {type:m[1].toLowerCase()==='png'?'png':'jpg',data:out};
}

function loadImage(src){
  return new Promise((resolve,reject)=>{
    const im=new Image();
    im.onload=()=>resolve(im);
    im.onerror=()=>reject(new Error('تعذرت قراءة إحدى الصور. أعيدي إضافة الشاهد ثم حاولي مجددًا.'));
    im.src=src;
  });
}

async function schoolLogo(){
  try{
    const response=await fetch('moe-logo.svg?v=20260920-1',{cache:'force-cache'});
    if(!response.ok)throw new Error('logo');
    const url=URL.createObjectURL(new Blob([await response.text()],{type:'image/svg+xml;charset=utf-8'}));
    try{
      const img=await loadImage(url);
      const canvas=document.createElement('canvas');
      canvas.width=1200;
      canvas.height=Math.round(canvas.width*img.naturalHeight/img.naturalWidth);
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      return {...decodeDataUrl(canvas.toDataURL('image/png')),w:canvas.width,h:canvas.height};
    }finally{URL.revokeObjectURL(url)}
  }catch(err){
    if(typeof PDF_LOGO_B64!=='string')throw new Error('تعذر تحميل شعار الوزارة. أعيدي المحاولة.');
    return {...decodeDataUrl('data:image/jpeg;base64,'+PDF_LOGO_B64),w:140,h:87};
  }
}

// Only the decorative ink and the logo are rendered. The header text, title,
// data, captions and approvals are real Word paragraphs and table cells.
function makeBand(){
  const c=document.createElement('canvas');
  c.width=1588;c.height=64;
  const ctx=c.getContext('2d');
  const gradient=ctx.createLinearGradient(0,0,c.width,0);
  gradient.addColorStop(0,'#206b86');
  gradient.addColorStop(.5,'#278782');
  gradient.addColorStop(1,'#39a57b');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,c.width,c.height);
  return decodeDataUrl(c.toDataURL('image/png'));
}

function fitSize(image,maxWidth,maxHeight){
  const scale=Math.min(maxWidth/image.w,maxHeight/image.h);
  return {width:Math.max(1,Math.floor(image.w*scale)),height:Math.max(1,Math.floor(image.h*scale))};
}

// A square photograph is not sufficient evidence of a QR code. In browsers
// without BarcodeDetector, look for the three QR finder patterns locally.
function looksLikeQR(image){
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,520/Math.max(image.naturalWidth,image.naturalHeight));
  const w=canvas.width=Math.round(image.naturalWidth*scale);
  const h=canvas.height=Math.round(image.naturalHeight*scale);
  if(Math.min(w,h)<21)return false;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
  const rgba=ctx.getImageData(0,0,w,h).data;
  const dark=new Uint8Array(w*h);
  for(let i=0;i<dark.length;i++){
    const j=4*i;
    dark[i]=rgba[j]+2*rgba[j+1]+rgba[j+2]<4*155?1:0;
  }
  function matches(a,b,c,d,e){
    const unit=(a+b+c+d+e)/7;
    return unit>=1 && Math.abs(c-3*unit)<unit &&
      [a,b,d,e].every(x=>Math.abs(x-unit)<unit*.65);
  }
  const centers=[];
  for(let y=0;y<h;y+=2){
    let runs=[],begin=0;
    for(let x=1;x<=w;x++){
      if(x<w&&dark[y*w+x]===dark[y*w+begin])continue;
      runs.push(x-begin);
      const black=dark[y*w+begin];
      begin=x;
      if(runs.length>5)runs.shift();
      if(!black||runs.length!==5||!matches(...runs))continue;
      const [,,c,d,e]=runs;
      const cx=Math.floor(x-e-d-c/2);
      let top=y,bottom=y;
      while(top>0&&dark[(top-1)*w+cx])top--;
      while(bottom+1<h&&dark[(bottom+1)*w+cx])bottom++;
      const cy=(top+bottom)/2;
      if(Math.abs(bottom-top+1-c)>c*.55)continue;
      let u=top-1,v=bottom+1;
      while(u>=0&&!dark[u*w+cx])u--;
      while(v<h&&!dark[v*w+cx])v++;
      const wu=top-u-1,wv=v-bottom-1;
      let first=u,last=v;
      while(first>=0&&dark[first*w+cx])first--;
      while(last<h&&dark[last*w+cx])last++;
      if(!matches(u-first,wu,bottom-top+1,wv,last-v))continue;
      if(centers.some(p=>Math.hypot(p.x-cx,p.y-cy)<Math.max(c,p.size)*2))continue;
      centers.push({x:cx,y:cy,size:c});
      if(centers.filter(p=>Math.abs(p.size-c)<c*.45).length>=3)return true;
    }
  }
  return false;
}
async function barcode(image,title){
  if(/بار\s*كود|كيو\s*[اآ]ر|رمز الاستجابة السريع|\b(?:qr(?:code)?|barcode)\b/i.test(title))return true;
  if(window.BarcodeDetector){
    try{if((await new window.BarcodeDetector().detect(image)).length)return true}catch(e){/* local fallback */}
  }
  return looksLikeQR(image);
}

async function prepareEvidence(items){
  const ready=[];
  for(const {img,title} of items){
    const image=await loadImage(img);
    ready.push({
      title,typeAndBytes:decodeDataUrl(img),w:image.naturalWidth,h:image.naturalHeight,
      barcode:items.length===1&&await barcode(image,title)
    });
  }
  return ready;
}

// Dimensions are in twips, except for ImageRun transformations (CSS pixels).
// Combine the template's 16-twip auxiliary column with the adjacent data cell.
const PAGE={width:11906,height:16838};
const GRID=[2542,4552,1984,2125];
const WIDTH=GRID.reduce((a,b)=>a+b,0);
const LEFT=210,RIGHT=PAGE.width-WIDTH-LEFT;
const TOP=2670,FOOTER=880;
const TEXT_FONT='Hacen Digital Arabia LT';
const TITLE_FONT='AL-Mohanad Bold';
const RED='C00000';
const LINE=345;
const ZERO={top:0,bottom:0,left:0,right:0};

function tableDate(value){
  // Keep each Hijri date intact within the narrow date column.
  return value.replace(/ — (?=من |إلى )/g,'\n').replace(/ إلى (?=\d)/g,'\nإلى ')
    .replace(/(\d+) \/ (\d+) \/ (\d+) هـ/g,'$1\u00a0/\u00a0$2\u00a0/\u00a0$3\u00a0هـ');
}
function readReport(){
  const type=selectedType(),program=val('program');
  const purple=val('tableColor')==='purple';
  const title=reportTitle(type,program);
  const typeName=['برنامج','مبادرة','ورشة'].includes(type)?'ال'+type:type;
  return {
    title,program,type,dateLabel:executionDateLabel(),date:executionDateValue(),
    evidenceTitle:title.replace(/^تقرير/,'شواهد'),
    target:val('target'),count:val('count'),
    rows:[
      {label:typeName?'الهدف من '+typeName:'الهدف',value:val('goal'),min:703},
      {label:'إجراءات التنفيذ',value:val('steps'),min:958},
      {label:'المخرجات وقياس الأثر',value:val('results'),min:1330}
    ],
    school:schoolLines(),preparer:val('preparer')||'—',approvals:approvalEntities(),
    fill:purple?'DAA7C9':'E7E6E6',labelColor:purple?'141414':'2F5496',
    titleColor:purple?'141414':'002060'
  };
}

// Estimate line counts conservatively before merging a barcode. Native Word
// rows may still grow for large text or different fonts. Never clip a report.
function layoutFor(d,items){
  const ctx=document.createElement('canvas').getContext('2d');
  function titleInset(text){
    ctx.font='bold 21.33px "'+TITLE_FONT+'", Arial, sans-serif';
    const estimated=Math.max(ctx.measureText(text).width*1.18,text.length*11.2);
    return Math.max(0,Math.floor((WIDTH-450-estimated*15)/2));
  }
  function lines(text,width,size=24){
    ctx.font='bold '+(size*2/3)+'px "'+TEXT_FONT+'", Arial, sans-serif';
    const limit=(width-240)/15*.9;
    let count=0;
    for(const line of text.split('\n')){
      count++;
      let current=0;
      for(const word of line.split(/\s+/)){
        const w=ctx.measureText(word+' ').width;
        if(current&&current+w>limit){count++;current=0}
        if(w>limit){count+=Math.ceil(w/limit)-1;current=w%limit}
        else current+=w;
      }
    }
    return count;
  }
  const titleLines=lines(d.title,WIDTH,32);
  const metaHeight=(a,b,c,e,min=772)=>Math.max(min,180+LINE*Math.max(
    lines(a,GRID[0]),lines(b,GRID[1]),lines(c,GRID[2],22),lines(e,GRID[3],22)
  ));
  let height=metaHeight(d.type?'اسم '+d.type:'عنوان التقرير',d.program,d.dateLabel,d.date)
    +metaHeight('الفئة المستهدفة',d.target,'عدد المستفيدات',d.count,985);
  for(const row of d.rows){
    height+=Math.max(row.min,180+LINE*Math.max(lines(row.label,GRID[0]),lines(row.value,WIDTH-GRID[0])));
  }
  const nameLines=Math.max(...d.approvals.map(a=>
    lines(a.name,WIDTH/d.approvals.length,26)+(a.label?lines(a.label,WIDTH/d.approvals.length,26):0)));
  const extra=Math.max(0,nameLines-2)*420+(lines(d.preparer,WIDTH-3800,26)-1)*420;
  const bottom=FOOTER+2680+extra;
  const available=PAGE.height-TOP-bottom-600*titleLines-420;
  const qrHeight=items.length===1&&items[0].barcode?
    Math.max(2833,2420+(items[0].title?lines(items[0].title,WIDTH-GRID[0],21)*330:0))+230:0;
  const merge=qrHeight>0&&height+qrHeight+300<=available;
  const signReport=!items.length||merge;
  const space=available-height-(merge?qrHeight:0)+(signReport?0:bottom-1040);
  const titleGap=Math.max(300,Math.min(1590,space));
  return {merge,signReport,titleGap,bottom:bottom+(merge?qrHeight:0),lines,titleInset};
}

function createWord(DX,d,items,logo){
  const layout=layoutFor(d,items),band=makeBand();
  let pictureId=0;
  const center=DX.AlignmentType.CENTER;
  const sizeOf=size=>({type:DX.WidthType.DXA,size});
  const border=(size=12,color='000000')=>({style:DX.BorderStyle.SINGLE,color,size,space:0});
  const none={style:DX.BorderStyle.NONE,size:0,color:'auto'};
  const all=s=>({top:s,bottom:s,left:s,right:s,insideHorizontal:s,insideVertical:s});
  const noBorders=all(none);
  function run(value,opt={}){
    const text=String(value??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'');
    const size=opt.size||24;
    return new DX.TextRun({
      text,size,sizeComplexScript:size,
      bold:!!opt.bold,boldComplexScript:!!opt.bold,
      font:{ascii:opt.font==='Arial'?'Arial':TEXT_FONT,hAnsi:opt.font==='Arial'?'Arial':TEXT_FONT,cs:opt.font||TEXT_FONT,eastAsia:'Arial'},
      language:{value:'en-US',bidirectional:'ar-SA'},
      color:opt.color||'0D0D0D',highlight:opt.highlight,
      // Preserve the natural order of mixed English, dates and numbers.
      rightToLeft:/[\u0621-\u064a]/.test(text)&&!/[A-Za-z0-9]/.test(text)?true:undefined
    });
  }
  function para(value,opt={}){
    return new DX.Paragraph({
      style:opt.style,
      bidirectional:true,alignment:opt.align||DX.AlignmentType.START,
      widowControl:false,keepNext:opt.keepNext,
      indent:opt.indent,border:opt.border,shading:opt.shading,
      spacing:{before:opt.before||0,after:opt.after||0,line:opt.line||LINE,lineRule:DX.LineRuleType.EXACT},
      children:Array.isArray(value)?value:[run(value,opt)]
    });
  }
  const paragraphs=(text,opt)=>text.split(/\r?\n/).map(s=>para(s,opt));
  const gap=(height=20)=>para('',{size:2,line:height});
  function cell(width,children,opt={}){
    return new DX.TableCell({
      width:sizeOf(width),columnSpan:opt.span,
      verticalAlign:DX.VerticalAlign.CENTER,
      borders:opt.borders,margins:opt.margins||ZERO,
      shading:opt.fill?{type:DX.ShadingType.CLEAR,fill:opt.fill,color:'auto'}:undefined,
      children
    });
  }
  function row(children,height,cantSplit=false){
    return new DX.TableRow({
      cantSplit,height:height?{value:height,rule:DX.HeightRule.ATLEAST}:undefined,children
    });
  }
  function table(columns,rows,borders=noBorders){
    return new DX.Table({
      width:sizeOf(columns.reduce((a,b)=>a+b,0)),columnWidths:columns,
      alignment:center,visuallyRightToLeft:true,layout:DX.TableLayoutType.FIXED,
      margins:ZERO,borders,rows
    });
  }
  function decoration(top){
    const height=top?28:40;
    return new DX.ImageRun({
      ...band,transformation:{width:794,height},
      altText:{id:++pictureId,name:top?'Top band':'Bottom band',description:'',title:''},
      floating:{
        horizontalPosition:{relative:DX.HorizontalPositionRelativeFrom.PAGE,offset:0},
        verticalPosition:{relative:DX.VerticalPositionRelativeFrom.PAGE,offset:top?0:PAGE.height*635-height*9525},
        wrap:{type:DX.TextWrappingType.NONE},behindDocument:true,allowOverlap:true,layoutInCell:false
      }
    });
  }
  function imagePara(image,size,alt){
    return new DX.Paragraph({
      alignment:center,bidirectional:false,
      spacing:{before:0,after:0,line:240,lineRule:DX.LineRuleType.AUTO},
      run:{size:2,sizeComplexScript:2},
      children:[new DX.ImageRun({...image,transformation:size,altText:{id:++pictureId,name:alt,title:alt,description:alt}})]
    });
  }

  function header(){
    const lines=['المملكة العربية السعودية','وزارة التعليم','الإدارة العامة للتعليم بمنطقة المدينة المنورة',...d.school];
    const label=lines.map(s=>para(s,{font:'Arial',size:20,bold:true,align:center,line:295,color:'000000'}));
    const badge=imagePara(logo,fitSize(logo,132,100),'شعار وزارة التعليم');
    return new DX.Header({children:[
      para([decoration(true),decoration(false)],{line:20}),
      table([4510,WIDTH-4510-3650,3650],[
        row([cell(4510,label),cell(WIDTH-4510-3650,[gap()]),cell(3650,[badge])],1600,true)
      ],{...noBorders,bottom:border(14)}),
      gap()
    ]});
  }
  function barcodeRow(){
    const item=items[0],wide=WIDTH-GRID[0];
    const content=[imagePara(item.typeAndBytes,fitSize(item,285,142),item.title||'باركود الشاهد')];
    if(item.title)content.push(para(item.title,{align:center,size:21,line:330,before:45}));
    return table([GRID[0],wide],[row([
      cell(GRID[0],[para('الشواهد',{bold:true,align:center,color:d.labelColor})],{fill:d.fill}),
      cell(wide,content,{margins:{...ZERO,left:108,right:108}})
    ],2833,true)],all(border()));
  }
  function signedFooter(){
    const signers=d.approvals;
    const columns=signers.map(()=>Math.floor(WIDTH/signers.length));
    columns[columns.length-1]+=WIDTH-columns.reduce((x,y)=>x+y,0);
    const cells=signers.map((s,i)=>{
      const content=[];
      if(s.label)content.push(para(s.label+' :',{size:26,bold:true,align:center,color:RED,line:420,after:340}));
      content.push(para(s.name,{size:26,bold:true,align:center,line:420}));
      return cell(columns[i],content,{margins:{...ZERO,left:75,right:75}});
    });
    return new DX.Footer({children:[
      // Keep these together even if the viewer substitutes a font and reflows the body.
      ...(layout.merge?[barcodeRow(),gap(230)]:[]),
      para([run('معدة التقرير :  ',{size:26,bold:true,color:RED}),run(d.preparer,{size:26,bold:true})],
        {indent:{right:1120,left:1120},line:435,after:840}),
      table(columns,[row(cells,1095,true)]),gap(50)
    ]});
  }
  function section(children,signed){
    // The selected section alone gets a distinct FIRST-page footer. The normal
    // footer is explicitly empty, even when a long report flows onto more pages.
    const headers={default:header()},footers={default:new DX.Footer({children:[gap()]})};
    if(signed){headers.first=header();footers.first=signedFooter()}
    return {
      properties:{
        type:DX.SectionType.NEXT_PAGE,titlePage:signed,
        page:{size:PAGE,margin:{left:LEFT,right:RIGHT,top:TOP,bottom:signed?layout.bottom:1060,header:485,footer:FOOTER}}
      },
      headers,footers,children
    };
  }
  function heading(text,after){
    const style={style:'Title',font:TITLE_FONT,align:center,bold:true,size:32,line:600,
      color:d.titleColor,keepNext:true};
    if(!/[A-Za-z0-9]/.test(text))return [para(text,{...style,after,highlight:DX.HighlightColor.LIGHT_GRAY})];
    // A single shaded paragraph keeps Latin and Arabic glyphs on the same grey band.
    const inset=layout.titleInset(text);
    return [
      para(text,{...style,indent:{left:inset,right:inset},
        shading:{type:DX.ShadingType.CLEAR,fill:'C0C0C0',color:'auto'}}),
      gap(after)
    ];
  }
  function report(){
    const padding={top:40,bottom:40,left:108,right:108};
    const verticalPadding=padding.top+padding.bottom;
    const label=(text,width=GRID[0],size=24)=>cell(width,[
      para(text,{bold:true,size,align:center,color:d.labelColor})
    ],{fill:d.fill,margins:padding});
    const value=(text,width,size=24)=>cell(width,paragraphs(text,{align:center,size}),{margins:padding});
    const meta=(a,b,c,e,min=772)=>row([
      label(a),value(b,GRID[1]),label(c,GRID[2],22),value(e,GRID[3],22)
    ],min-verticalPadding,true);
    const wide=WIDTH-GRID[0];
    const rows=[
      meta(d.type?'اسم '+d.type:'عنوان التقرير',d.program,d.dateLabel,tableDate(d.date)),
      meta('الفئة المستهدفة',d.target,'عدد المستفيدات',d.count,985),
      ...d.rows.map(r=>row([
        label(r.label),cell(wide,paragraphs(r.value),{span:3,margins:padding})
      ],r.min-verticalPadding))
    ];
    return section([...heading(d.title,layout.titleGap),table(GRID,rows,all(border()))],layout.signReport);
  }

  function evidencePage(group,isLast){
    const gutter=300;
    const col=Math.floor((WIDTH-gutter)/2);
    const dims=[col,WIDTH-2*col,col];
    const block=layout.lines(d.evidenceTitle,WIDTH,32)*600+layout.lines(d.date,WIDTH,22)*340+460;
    const maxHeight=Math.floor((PAGE.height-TOP-(isLast?layout.bottom:1060)-block-gutter-1030)/2);
    const height=Math.min(4280,Math.max(2200,maxHeight));
    const edge=border(9,'BBBBBB');
    const borders={top:edge,bottom:edge,left:edge,right:edge};
    function card(item){
      const content=[];
      if(item){
        const caption=item.title?layout.lines(item.title,col,21)*330+160:0;
        const sz=fitSize(item,Math.floor((col-390)/15),Math.max(38,Math.floor((height-caption-450)/15)));
        content.push(imagePara(item.typeAndBytes,sz,item.title||'شاهد'));
        if(item.title)content.push(para(item.title,{
          align:center,size:21,before:100,line:330,border:{top:border(4,'DDDDDD')}
        }));
      }else content.push(gap());
      return cell(col,content,{borders,margins:{left:135,right:135,top:110,bottom:110}});
    }
    const pair=i=>row([card(group[i]),cell(dims[1],[gap()]),card(group[i+1])],height,true);
    return section([
      ...heading(d.evidenceTitle,80),
      para(d.date,{align:center,size:22,color:'555555',line:340,after:380,keepNext:true}),
      table(dims,[pair(0),row([cell(WIDTH,[gap()],{span:3})],gutter,true),pair(2)])
    ],isLast);
  }

  const sections=[report()];
  if(!layout.merge){
    for(let i=0;i<items.length;i+=4)sections.push(evidencePage(items.slice(i,i+4),i+4>=items.length));
  }
  return new DX.Document({
    creator:'مركز مصادر التعلم - متوسطة جميلة بنت عمر بن الخطاب',title:d.title,
    description:'نسخة Word قابلة للتعديل من صانع التقارير',
    styles:{default:{
      document:{run:{font:TEXT_FONT,size:24,sizeComplexScript:24},paragraph:{spacing:{before:0,after:0}}},
      title:{run:{font:TITLE_FONT,size:32,sizeComplexScript:32,bold:true,boldComplexScript:true,color:d.titleColor},
        paragraph:{alignment:center,spacing:{before:0,after:0}}}
    }},sections
  });
}

function validateWord(){
  const type=$w('reportType');
  if(type&&type.value==='other'&&!val('otherReportType'))throw new Error('اكتبي نوع التقرير في خانة "أخرى" قبل إنشاء ملف Word.');
  const err=validateExecutionFields();
  if(err)throw new Error(err);
}
async function buildWord(){
  validateWord();
  const d=readReport(),evidence=selectedEvidence();
  let DX=window.docx;
  if(!DX?.Packer){
    // Backup for browsers that did not load the original classic script.
    try{DX=await import('https://cdn.jsdelivr.net/npm/docx@9.6.1/dist/index.mjs')}
    catch(e){throw new Error('تعذر تحميل محرك Word. تحققي من الاتصال بالإنترنت ثم أعيدي المحاولة.')}
  }
  const [logo,items]=await Promise.all([schoolLogo(),prepareEvidence(evidence)]);
  return DX.Packer.toBlob(createWord(DX,d,items,logo));
}
function downloadBlob(blob,name){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=name;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function exportWord(){
  const b=$w('wordBtn');
  if(!b)return;
  const old=b.textContent;
  const filename='تقرير-'+safeFileName(val('program'))+'.docx';
  b.disabled=true;
  b.textContent='جارٍ إنشاء Word...';
  if(typeof show==='function')show('جارٍ إنشاء ملف Word قابل للتعديل...');
  try{
    const blob=await buildWord();
    if(!blob||blob.size<1000)throw new Error('لم يتم إنشاء ملف Word بشكل صحيح.');
    downloadBlob(blob,filename);
    if(typeof show==='function')show('تم إنشاء ملف Word قابل للتعديل بنجاح، مع بقاء تصدير PDF كما هو.');
  }catch(e){
    console.error(e);
    if(typeof show==='function')show(e.message||'تعذر إنشاء ملف Word.');
  }finally{
    b.disabled=false;
    b.textContent=old;
  }
}
const btn=$w('wordBtn');
if(btn)btn.addEventListener('click',exportWord);
})();
