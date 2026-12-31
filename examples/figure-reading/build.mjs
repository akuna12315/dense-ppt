// Run with the unmodified Figure 1 from the public corner.py paper.
// These coordinates describe that figure only. Never substitute a new paper here.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import ziplib from 'jszip'
import {render} from '../../engine.ts'
import {groupExhibits} from './groups.mjs'

const [mode,input,file]=process.argv.slice(2)
if(!['brief','talk'].includes(mode)||!input||!file||path.extname(file).toLowerCase()!=='.pptx')
 throw Error('node examples/figure-reading/build.mjs brief|talk figure.png new.pptx')
const png=fs.readFileSync(input)
if(createHash('sha256').update(png).digest('hex')!=='b9b797c3acc66f40c3a21c973be20a2b69c4acdbc8eae7b3c16bad1e8c882c3d')
 throw Error('Expected the original 772×772 Figure 1. Do not apply these crops to other images.')
const art='data:image/png;base64,'+png.toString('base64')
const navy='102B49',text='233B54',blue='165ABD',teal='007C79',rust='AF4817',light='CAD9E5',slate='4F6477'
const slides=[],notes=[],crops=[]
let items
function page(cues){
 items=[]
 slides.push({theme:'classic',backdrop:[],items})
 notes.push(cues);crops.push([])
}
function line(id,x,y,w,h,color){items.push({kind:'rect',id,x,y,w,h,color})}
function txt(id,t,x,y,w,size,color=text,bold=false){
 const ls=t.split('\n'),h=ls.length*size*1.38
 items.push({kind:'text',id,text:t,runs:ls.map(text=>[{text}]),size,color,bold,x,y,w,h})
}
function pic(id,x,y,w,view=[0,0,772,772]){
 const [l,t,r,b]=view
 items.push({kind:'image',id,x,y,w,h:w*(b-t)/(r-l),data:art})
 crops.at(-1).push([l,t,772-r,772-b].map(v=>Math.round(v*100000/772)))
}
function header(title,sub){
 txt('标题',title,38,18,894,29,navy,true)
 txt('导语',sub,40,68,884,17,slate)
 line('页眉线',40,109,880,1,light)
}
function foot(n,credit){
 line('页脚线',40,496,880,1,light)
 txt('来源',credit,40,506,830,11,slate)
 txt('页码','0'+n,897,503,28,13,navy,true)
}
if(mode==='brief'){
page('这张图记录了三个变量。每个样本有 x、y 和 log α 三个值，按不同方式取一个数或两个数，就能画出右边的六格图。作者为展示马尔可夫链蒙特卡洛模拟结果设计了默认设置，论文没有说明这张演示图中的样本是如何生成的。\n先找第一列的蓝框。直方图右边有个不起眼的小隆起。向下移动到橙框，就能看到较大的 x 值附近还有一圈小轮廓，位置高于主密集区。\n再比较最下排两幅绿框图，纵轴都是 log α。左图在主密集区右侧还有一圈小轮廓，右图只有一个明显的中心。这是对图形的定性观察，无法据此直接读出精确的协方差。')
txt('论文标识','corner.py',37,21,384,36,navy,true)
txt('标题','一张图看清三个变量的分布与关系',39,88,464,25,navy,true)
txt('用途','corner.py 用 matplotlib 绘制散点图矩阵，最初\n用于展示马尔可夫链蒙特卡洛（MCMC）模拟结果。',40,139,468,16.5,text)
line('正文线',40,211,411,1,light)
function readout(n,col,topic,body){
 const yy=229+87*n
 txt('读图标题'+n,topic,40,yy,418,18,col,true)
 txt('读图说明'+n,body,40,yy+33,432,15.6,text)
}
readout(0,blue,'沿对角线，找出每个变量的分布','三个直方图依次显示 x、y 和 log α 的分布。\n左上图的主峰右侧还有一处小幅隆起。')
readout(1,rust,'沿第一列，查看对应的 y 值','在同一段 x 范围内，主密集区右上方还有一圈\n小轮廓。这里的样本聚集在更高的 y 值附近。')
readout(2,teal,'沿最下排，比较两种投影','两图共用纵轴 log α。左图有两处样本聚集，\n右图换用 y 作横轴，只看到一个明显的中心。')
const gx=452,gy=10,g=476
pic('论文图1完整图',gx,gy,g)
const cells=[[102,40],[102,254],[315,254],[102,467],[315,467],[528,467]]
for(const [j,[u,v]] of cells.entries()){
 const x=gx+u*g/772-1,y=gy+v*g/772-1,w=203*g/772+2,col=[blue,rust,blue,teal,teal,blue][j]
 for(const [q,[dx,dy,c,d]] of [[0,0,w,1.4],[0,w-1.4,w,1.4],[0,0,1.4,w],[w-1.4,0,1.4,w]].entries())line('面板'+j+'边'+q,x+dx,y+dy,c,d,col)
}
line('页脚线',40,492,880,1,light)
txt('论文来源','Daniel Foreman-Mackey (2016). JOSS 1(2), 24.   doi.org/10.21105/joss.00024',40,504,525,11,slate)
txt('图题','图 1　论文原图，彩色边框为讲解所加。',684,502,255,12,slate)
}else{
page('先看右图左上角。最高的那根柱子很显眼，但沿着它的右坡往下看，柱子又抬起来了一点。落在这段 x 范围里的样本，沿另一个方向看会聚在哪里？\n这正是 corner.py 能帮我们看清的问题。作者最初想展示马尔可夫链蒙特卡洛模拟的结果，因此按这个用途选了默认设置。其他类型的多维样本也可以用它来画。\n论文把图 1 作为演示，没有说明这批样本来自哪次模拟。接下来只用这张图，先认清每个格子，再回到这个小隆起。')
line('左侧标题区域',0,0,445,540,navy)
txt('论文刊物','Journal of Open Source Software     /     2016',41,40,384,13,'BFD7F1')
txt('标题','corner.py',38,113,398,64,'FFFFFF',true)
txt('副标题','散点图矩阵读图指南',41,214,395,31,'FFFFFF',true)
line('段落分隔',42,292,49,3,'50CEBD')
txt('导语','这个 Python 模块用 matplotlib 绘图，\n把多维样本的一维和二维投影排在一起。',41,308,389,18,'E7F4FF')
txt('应用','作者最初用它展示马尔可夫链蒙特卡洛\n（MCMC）模拟的结果。',41,376,389,18,'E7F4FF')
txt('作者','Daniel Foreman-Mackey',41,461,375,16,'FFFFFF',true)
txt('文献信息','JOSS  1(2), 24      doi.org/10.21105/joss.00024',41,490,395,12,'BCD4EE')
pic('图1完整图',455,12,490)
txt('图题','图 1　corner.py 生成的三变量散点图矩阵',487,494,445,14,slate)
page('假设每个样本都记录了三个数，分别是 x、y 和 log α。蓝色对角线上的每一格只取其中一个数。比如左上角那格，柱子越高，落在对应 x 区间里的样本越多。\n现在要同时看 x 和 y。沿第一列往下找，再从第二行向左看，交点就是橙框。每个样本的两个值决定它在这幅散点图里的位置。最下排两格也按同样的规则排列。\n三个变量两两配对，一共只有三种组合。上三角如果再画一遍，就只是交换了横纵轴。下面把第一列的前两格单独拿出来看。')
header('三个变量各有一幅直方图，两两配对得到三幅散点图','定位散点图时，先按列找横轴变量，再按行找纵轴变量。')
const g=365,gx=38,gy=120
pic('论文图1完整图',gx,gy,g)
const cells=[[102,40],[102,254],[315,254],[102,467],[315,467],[528,467]]
function group(k,idx,col,ttl,body){
 const y=135+119*k
 for (const j of idx){
  let [u,v]=cells[j],x=gx+u*g/772-1,a=gy+v*g/772-1,w=203*g/772+2
  for(const [q,[dx,dy,c,d]] of [[0,0,w,1.5],[0,w-1.5,w,1.5],[0,0,1.5,w],[w-1.5,0,1.5,w]].entries())line('面板'+j+'边'+q,x+dx,a+dy,c,d,col)
 }
 const grid=[[0,0],[0,1],[1,1],[0,2],[1,2],[2,2]]
 grid.forEach(([c,r],q)=>line('定位图'+k+'格'+q,441+c*15,y+22+r*15,12,12,idx.includes(q)?col:'DCE6ED'))
 txt('分组标题'+k,ttl,513,y,412,20,col,true)
 txt('分组内容'+k,body,513,y+37,415,17)
 if(k<2)line('分组线'+k,441,y+102,479,.65,light)
}
group(0,[0,2,5],blue,'对角线上的直方图','从左上到右下依次是 x、y 和 log α。\n每幅图只保留一个变量，显示其分布。')
group(1,[1],rust,'第二行第一列的散点图','第一列以 x 为横轴，第二行以 y 为纵轴。\n两者交叉的位置显示 x 和 y 的联合分布。')
group(2,[3,4],teal,'最下排的两幅散点图','两幅图共用纵轴 log α，横轴分别为 x、y。\n沿同一行看，就能比较不同的变量组合。')
foot(2,'Foreman-Mackey (2016)，图 1。彩色边框和右侧位置标记为讲解所加。')
page('先看左上图。主峰过后，柱子逐渐变矮，接着有几根又稍微高了一些。只看这张直方图，我们能看出这一段的样本数有变化，却看不到对应的 y 值。\n让视线竖直往下移到橙框。两个框的左右边界完全对齐，所以读的是同一段 x 范围。橙框里的小轮廓在主密集区的右上方，说明这里还有一处样本聚集，位置比主密集区更高。\n方框只用来引导视线，边界没有统计含义。接下来继续沿第一列往下走，看看换成 log α 后，这个较大的 x 区间里还能看到什么。')
header('直方图右侧的小隆起，在散点图里是什么样？','上下两图共用横轴 x。找到横轴上的刻度 3，再看它右边的柱子和散点。')
// Restore the original horizontal axis from the foot of column 1 without redrawing tick labels.
const anchorX=35,anchorY=126,k=.716
const X=u=>anchorX+(u-12)*k,Y=v=>anchorY+(v-38)*k
pic('原图第一列前两格',anchorX,anchorY,(309-12)*k,[12,38,309,459])
pic('第一列共用横轴',anchorX,Y(459),(309-12)*k,[12,671,309,767])
function frame(id,x,y,w,h,col,lw=1.6){
 for(const [j,[a,b,c,d]] of [[-lw,-lw,w+2*lw,lw],[-lw,h,w+2*lw,lw],[-lw,0,lw,h],[w,0,lw,h]].entries())line(id+j,x+a,y+b,c,d,col)
}
function lens(n,t,col,yy){
 const ax=194,bx=288,h=79,w=177
 frame('定位框'+n+'-',X(ax),Y(t),k*(bx-ax),k*h,col)
 const mid=Y(t+h/2)
 line('局部引线'+n,X(bx)+2,mid-.55,310-X(bx)-2,1.1,col)
 pic('框内原图放大'+n,313,yy,w,[ax,t,bx,t+h])
 frame('细节框'+n+'-',313,yy,w,w*h/(bx-ax),col,1.5)
}
lens(1,162,blue,139)
lens(2,295,rust,322)
txt('一维标题','直方图里有一段小幅回升',534,146,387,21,blue,true)
txt('一维解释','沿主峰右侧往下看，柱子先变矮，\n在 x 略大于 3 的地方又变高了一点。\n这些样本的 y 值集中在哪里？',534,192,388,17)
line('说明分隔',313,305,607,1,light)
txt('二维标题','散点图右上方有一圈小轮廓',534,328,387,21,rust,true)
txt('二维解释','在同一段 x 范围里，橙框内的小轮廓\n位于主密集区的右上方。与主密集区\n相比，这里的样本聚集在更高的 y 值处。',534,374,388,17)
foot(3,'Foreman-Mackey (2016)，图 1 第一列。蓝框和橙框标出相同的 x 范围，中间两图为原图局部放大。')
page('绿色短线标出了两图的纵轴零刻度。先看左图。纵轴已经换成 log α，在较大的 x 值处还是能看到一圈小轮廓。这一次，小轮廓和主密集区的中心大致处于同一高度，都靠近纵轴的零刻度。\n再沿这一行向右看。纵轴和刻度没有变，横轴换成了 y。现在几层轮廓围着同一个中心，右侧看不到刚才那样单独的一小圈。两幅图来自同一批样本，投影方向决定了哪些细节容易看见。\n回到开头的问题。直方图帮我们找到值得追踪的区间，沿列查看能找出另一个变量在哪些位置聚集，沿行比较又能看到不同的组合。仅凭轮廓形状无法断定两个变量独立，也无法读出精确的协方差。')
header('换个横轴，同一批样本呈现不同的聚集形态','两图共用纵轴 log α。沿绿色短线标出的零刻度向右看，比较两幅图中的闭合轮廓。')
pic('最下行前两格',40,136,574,[0,462,522,772])
// Three reference ticks outside the original plots, at the printed 0.0 tick.
const ratio=574/522
const zeroY=136+(571-462)*ratio
for(const [i,[a,b]] of [[88,99],[307,313],[521,532]].entries()){
 line('零刻度标记'+i,40+a*ratio,zeroY-1.45,(b-a)*ratio,2.9,teal)
}
txt('左图解释','左图有两处聚集',655,139,266,19,teal,true)
txt('左图描述','主密集区靠近 x = 0。\n右侧还有一圈小轮廓，两处\n都集中在 log α = 0 附近。',655,176,276,16.5)
txt('右图解释','右图只有一个明显中心',655,255,266,19,teal,true)
txt('右图描述','几层轮廓围绕同一个中心，\n大致位于 y = 0 附近。右侧\n看不到单独的小轮廓。',655,291,276,16.5)
line('结论线',655,379,263,1,light)
txt('解释范围','读图可以比较分布形状。\n计算协方差还需要配对样本\n或相应的统计量。',655,394,277,16.5,navy,true)
foot(4,'Foreman-Mackey (2016)，图 1 最下排局部放大。绿色短线为讲解所加，原图比例和刻度不变。')
}
const z=await ziplib.loadAsync(await render(slides))
const source='Daniel Foreman-Mackey (2016). corner.py: Scatterplot matrices in Python. JOSS 1(2), 24, Figure 1. https://doi.org/10.21105/joss.00024  CC BY 4.0 https://creativecommons.org/licenses/by/4.0/'
for(let i=0;i<slides.length;i++){
 const f='ppt/slides/slide'+(i+1)+'.xml'
 let xml=await z.file(f).async('string'),j=0
 xml=xml.replace(/<p:blipFill>[\s\S]*?<\/p:blipFill>/g,m=>{
 const [l,t,r,b]=crops[i][j++]
 return m.replace(/<a:srcRect[^>]*\/>/g,'').replace('<a:stretch>', '<a:srcRect l="'+l+'" t="'+t+'" r="'+r+'" b="'+b+'"/><a:stretch>')
 })
 if(j!==crops[i].length)throw Error('picture count')
 z.file(f,groupExhibits(xml,i+1,mode))
 const path='ppt/notesSlides/notesSlide'+(i+1)+'.xml'
 const nf=z.file(path)
 if(!nf)throw Error('Missing notes slide')
 {
 let note=await nf.async('string')
 note=note.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,m=>m.includes('type="body"')?m.replace(/<p:txBody>[\s\S]*?<\/p:txBody>/,'<p:txBody><a:bodyPr/><a:lstStyle/>'+[...notes[i].split('\n'),'',source].map(t=>'<a:p><a:r><a:rPr lang="zh-CN"/><a:t>'+t+'</a:t></a:r></a:p>').join('')+'</p:txBody>'):m)
 z.file(path,note)
 }
}
fs.writeFileSync(file,await z.generateAsync({type:'nodebuffer',compression:'DEFLATE'}),{flag:'wx'})
