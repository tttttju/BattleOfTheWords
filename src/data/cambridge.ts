import type { WordEntry, WordList } from '../core/types';

export type CambridgeLevelId = 'starters' | 'movers' | 'flyers' | 'ket' | 'pet';

export interface CambridgeWord extends WordEntry {
  readonly isNew: boolean;
}

export interface CambridgeTopic {
  readonly id: string;
  readonly levelId: CambridgeLevelId;
  readonly name: string;
  readonly words: readonly CambridgeWord[];
}

export interface CambridgeLevel {
  readonly id: CambridgeLevelId;
  readonly name: string;
  readonly cefr: string;
  readonly goal: string;
  readonly topics: readonly CambridgeTopic[];
}

function parseTopic(levelId: CambridgeLevelId, idx: number, name: string, raw: string): CambridgeTopic {
  const words: CambridgeWord[] = raw
    .trim()
    .split('\n')
    .map((line) => {
      const parts = line.trim().split('|');
      return { en: parts[0], zh: parts[1], isNew: parts[2] !== '0' };
    });
  return { id: `builtin-cambridge-${levelId}-${idx}`, levelId, name, words };
}

export const CAMBRIDGE_LEVELS: readonly CambridgeLevel[] = [
  {
    id: 'starters',
    name: 'Starters',
    cefr: 'Pre A1',
    goal: '听懂生活常见词、用简短词句描述图片。',
    topics: [
      parseTopic('starters', 1, '身体与人物', `
head|头|1
face|脸|1
eye|眼睛|1
ear|耳朵|1
nose|鼻子|1
mouth|嘴|1
hair|头发|1
arm|手臂|1
hand|手|1
leg|腿|1
foot|脚（复数 feet）|1
body|身体|1
boy|男孩|1
girl|女孩|1
child|孩子（复数 children）|1
man|男人（复数 men）|1
woman|女人（复数 women）|1
`),
      parseTopic('starters', 2, '家人与朋友', `
mother|母亲|1
father|父亲|1
mum|妈妈|1
dad|爸爸|1
sister|姐妹|1
brother|兄弟|1
grandma|奶奶或外婆|1
grandpa|爷爷或外公|1
family|家庭|1
friend|朋友|1
cousin|堂表兄弟姐妹|1
baby|婴儿|1
`),
      parseTopic('starters', 3, '动物', `
cat|猫|1
dog|狗|1
bird|鸟|1
fish|鱼|1
duck|鸭子|1
horse|马|1
cow|奶牛|1
sheep|绵羊|1
goat|山羊|1
frog|青蛙|1
monkey|猴子|1
tiger|老虎|1
elephant|大象|1
giraffe|长颈鹿|1
zebra|斑马|1
lion|狮子|1
snake|蛇|1
rabbit|兔子|1
mouse|老鼠（复数 mice）|1
animal|动物|1
`),
      parseTopic('starters', 4, '食物', `
apple|苹果|1
banana|香蕉|1
orange|橙子|1
pear|梨|1
grape|葡萄|1
watermelon|西瓜|1
bread|面包|1
rice|米饭|1
egg|鸡蛋|1
milk|牛奶|1
water|水|1
juice|果汁|1
cake|蛋糕|1
carrot|胡萝卜|1
potato|土豆|1
tomato|西红柿|1
chicken|鸡肉；鸡|1
breakfast|早餐|1
lunch|午餐|1
dinner|晚餐|1
food|食物|1
`),
      parseTopic('starters', 5, '家居', `
house|房子|1
home|家|1
room|房间|1
bedroom|卧室|1
bathroom|浴室|1
kitchen|厨房|1
living room|客厅|1
bed|床|1
chair|椅子|1
table|桌子|1
door|门|1
window|窗户|1
sofa|沙发|1
clock|钟|1
garden|花园|1
lamp|灯|1
cupboard|柜子|1
`),
      parseTopic('starters', 6, '学校与玩具', `
school|学校|1
teacher|老师|1
classroom|教室|1
book|书|1
pen|钢笔|1
pencil|铅笔|1
ruler|尺子|1
eraser|橡皮（英式 rubber）|1
bag|包|1
desk|书桌|1
paper|纸|1
picture|图片|1
toy|玩具|1
ball|球|1
doll|玩偶|1
teddy bear|泰迪熊|1
kite|风筝|1
robot|机器人|1
`),
      parseTopic('starters', 7, '衣物与颜色', `
shirt|衬衫|1
T-shirt|T恤|1
dress|连衣裙|1
skirt|短裙|1
trousers|长裤|1
shoes|鞋|1
sock|袜子|1
hat|帽子|1
red|红色|1
blue|蓝色|1
yellow|黄色|1
green|绿色|1
black|黑色|1
white|白色|1
pink|粉色|1
purple|紫色|1
brown|棕色|1
grey|灰色（美式 gray）|1
`),
      parseTopic('starters', 8, '动作', `
run|跑|1
walk|走|1
jump|跳|1
swim|游泳|1
fly|飞|1
sit|坐|1
stand|站|1
eat|吃|1
drink|喝|1
read|读|1
write|写|1
draw|画|1
sing|唱|1
play|玩|1
look|看|1
listen|听|1
open|打开|1
close|关闭|1
give|给|1
take|拿|1
like|喜欢|1
want|想要|1
help|帮助|1
smile|微笑|1
`),
      parseTopic('starters', 9, '交通与时间', `
car|汽车|1
bus|公共汽车|1
train|火车|1
bike|自行车|1
plane|飞机|1
boat|小船|1
street|街道|1
park|公园|1
shop|商店|1
morning|早晨|1
afternoon|下午|1
evening|傍晚|1
night|夜晚|1
today|今天|1
day|一天|1
`),
      parseTopic('starters', 10, '描述与位置', `
big|大的|1
small|小的|1
long|长的|1
short|短的|1
happy|高兴的|1
sad|伤心的|1
beautiful|漂亮的|1
old|老的；旧的|1
new|新的|1
clean|干净的|1
dirty|脏的|1
in|在……里面|1
on|在……上面|1
under|在……下面|1
behind|在……后面|1
next to|紧挨着|1
between|在……之间|1
in front of|在……前面|1
`),
      parseTopic('starters', 11, '问答与功能词', `
what|什么|1
where|哪里|1
who|谁|1
which|哪一个|1
how many|多少|1
how old|多大|1
yes|是|1
no|不|1
please|请|1
thank you|谢谢|1
hello|你好|1
goodbye|再见|1
and|和|1
but|但是|1
can|能够|1
my|我的|1
your|你的|1
this|这个|1
that|那个|1
these|这些|1
those|那些|1
`),
      parseTopic('starters', 12, '数字', `
one|一|1
two|二|1
three|三|1
four|四|1
five|五|1
six|六|1
seven|七|1
eight|八|1
nine|九|1
ten|十|1
eleven|十一|1
twelve|十二|1
thirteen|十三|1
fourteen|十四|1
fifteen|十五|1
sixteen|十六|1
seventeen|十七|1
eighteen|十八|1
nineteen|十九|1
twenty|二十|1
`),
    ],
  },
  {
    id: 'movers',
    name: 'Movers',
    cefr: 'A1',
    goal: '描述地点、过去的简单经历、日常活动和身体感受。',
    topics: [
      parseTopic('movers', 1, '家居与生活', `
address|地址|1
balcony|阳台|1
basement|地下室|1
blanket|毯子|1
roof|屋顶|1
stairs|楼梯|1
upstairs|在楼上|1
downstairs|在楼下|1
shower|淋浴|1
towel|毛巾|1
toothbrush|牙刷|1
toothpaste|牙膏|1
wash|洗|1
lift|电梯（美式 elevator）|1
floor|楼层|1
seat|座位|1
dream|梦；做梦|1
`),
      parseTopic('movers', 2, '城市与乡村', `
city|城市|1
town|城镇|1
village|村庄|1
country|国家；乡村|1
countryside|乡村|1
building|建筑物|1
library|图书馆|1
hospital|医院|1
cinema|电影院|1
market|市场|1
supermarket|超市|1
bus stop|公交站|1
bus station|公交车站|1
car park|停车场|1
centre|中心（美式 center）|1
map|地图|1
road|道路|1
`),
      parseTopic('movers', 3, '自然与动物', `
forest|森林|1
field|田野|1
grass|草|1
mountain|山|1
lake|湖|1
river|河|1
island|岛|1
waterfall|瀑布|1
rock|岩石|1
plant|植物|1
leaf|叶子（复数 leaves）|1
dolphin|海豚|1
whale|鲸|1
shark|鲨鱼|1
kangaroo|袋鼠|1
bat|蝙蝠|1
panda|熊猫|1
insect|昆虫|1
fly|苍蝇|0
farm|农场|1
`),
      parseTopic('movers', 4, '健康与身体', `
doctor|医生|1
dentist|牙医|1
nurse|护士|1
headache|头痛|1
earache|耳痛|1
toothache|牙痛|1
stomach ache|胃痛|1
cough|咳嗽|1
cold|感冒|1
temperature|体温；温度|1
ill|生病的|1
hurt|疼痛；受伤|1
medicine|药品|1
neck|脖子|1
shoulder|肩膀|1
back|背部|1
beard|胡须|1
moustache|小胡子|1
`),
      parseTopic('movers', 5, '食物与物品', `
cheese|奶酪|1
soup|汤|1
salad|沙拉|1
sandwich|三明治|1
pasta|意大利面|1
vegetable|蔬菜|1
cup|杯子|1
bottle|瓶子|1
bowl|碗|1
glass|玻璃杯|1
plate|盘子|1
coffee|咖啡|1
tea|茶|1
cook|烹饪；厨师|1
hungry|饿的|1
thirsty|口渴的|1
`),
      parseTopic('movers', 6, '学校与娱乐', `
homework|家庭作业|1
lesson|课程|1
classmate|同班同学|1
break|休息|1
test|测验|1
comic|漫画|1
film|电影（美式 movie）|1
video|视频|1
website|网站|1
internet|互联网|1
email|电子邮件|1
message|消息|1
band|乐队|1
pool|水池|1
swimming pool|游泳池|1
player|运动员|1
goal|进球|1
party|聚会|1
present|礼物|1
holiday|假期|1
`),
      parseTopic('movers', 7, '衣服与描述', `
coat|外套|1
scarf|围巾|1
sweater|毛衣|1
helmet|头盔|1
curly|卷曲的|1
straight|直的|1
fair|浅色的|1
thin|薄的|1
strong|强壮的|1
weak|虚弱的|1
quick|快的|1
slow|慢的|1
quiet|安静的|1
loud|响亮的|1
careful|小心的|1
busy|忙碌的|1
different|不同的|1
same|相同的|1
easy|容易的|1
difficult|困难的|1
`),
      parseTopic('movers', 8, '动作与经历', `
carry|搬；携带|1
bring|带来|1
buy|购买|1
choose|选择|1
climb|攀爬|1
dance|跳舞|1
drop|掉落|1
fall|落下|1
find|找到|1
get dressed|穿衣服|1
go shopping|去购物|1
hop|单脚跳|1
invite|邀请|1
move|移动|1
need|需要|1
practise|练习（动词）|1
practice|练习（名词）|1
sail|乘船航行|1
skate|滑冰|1
skip|跳跃|1
wait|等待|1
wake up|醒来|1
work|工作|1
visit|拜访|1
`),
      parseTopic('movers', 9, '时间与天气', `
Monday|星期一|1
Tuesday|星期二|1
Wednesday|星期三|1
Thursday|星期四|1
Friday|星期五|1
Saturday|星期六|1
Sunday|星期日|1
week|周|1
weekend|周末|1
yesterday|昨天|1
last night|昨晚|1
cloud|云|1
rain|雨|1
wind|风|1
snow|雪|1
weather|天气|1
sunny|晴朗的|1
cloudy|多云的|1
windy|有风的|1
rainy|下雨的|1
`),
      parseTopic('movers', 10, '表达与连接', `
always|总是|1
usually|通常|1
sometimes|有时|1
never|从不|1
often|经常|1
before|在……之前|1
after|在……之后|1
because|因为|1
when|当……时|1
where|在……的地方|0
than|比|1
more|更多|1
most|最多|1
better|更好|1
best|最好|1
again|再次|1
around|在周围|1
outside|在外面|1
inside|在里面|1
near|靠近|1
first|第一；首先|1
second|第二|1
third|第三|1
`),
    ],
  },
  {
    id: 'flyers',
    name: 'Flyers',
    cefr: 'A2',
    goal: '用较完整句子讲故事、描述旅行、校园与自然现象。',
    topics: [
      parseTopic('flyers', 1, '校园与学习', `
dictionary|词典|1
subject|学科|1
student|学生|1
science|科学|1
history|历史|1
geography|地理|1
maths|数学（美式 math）|1
timetable|时间表|1
project|项目|1
college|学院|1
university|大学|1
exam|考试|1
information|信息|1
fact|事实|1
example|例子|1
mistake|错误|1
answer|回答；答案|1
conversation|交谈|1
`),
      parseTopic('flyers', 2, '旅行与交通', `
airport|机场|1
entrance|入口|1
exit|出口|1
journey|旅程|1
tour|游览|1
hotel|酒店|1
restaurant|餐馆|1
suitcase|行李箱|1
backpack|背包（英式 rucksack）|1
taxi|出租车|1
traffic|交通|1
bridge|桥|1
station|车站|1
passenger|乘客|1
ticket|票|1
direction|方向|1
east|东|1
west|西|1
north|北|1
south|南|1
straight ahead|一直向前|1
`),
      parseTopic('flyers', 3, '自然与环境', `
desert|沙漠|1
cave|洞穴|1
stream|小溪|1
waterfall|瀑布|0
environment|环境|1
Earth|地球|1
space|太空|1
planet|行星|1
star|星星|1
dinosaur|恐龙|1
butterfly|蝴蝶|1
beetle|甲虫|1
eagle|鹰|1
swan|天鹅|1
tortoise|陆龟|1
camel|骆驼|1
wing|翅膀|1
wood|木材|1
stone|石头|1
storm|暴风雨|1
fog|雾|1
`),
      parseTopic('flyers', 4, '家居与物品', `
fridge|冰箱|1
oven|烤箱|1
cooker|炉灶|1
shelf|架子|1
cushion|靠垫|1
envelope|信封|1
stamp|邮票|1
key|钥匙|1
gate|大门|1
soap|肥皂|1
shampoo|洗发水|1
comb|梳子|1
brush|刷子|1
umbrella|雨伞|1
scissors|剪刀|1
glue|胶水|1
screen|屏幕|1
file|文件|1
diary|日记|1
calendar|日历|1
`),
      parseTopic('flyers', 5, '饮食', `
cereal|谷物早餐|1
flour|面粉|1
butter|黄油|1
jam|果酱|1
honey|蜂蜜|1
sugar|糖|1
salt|盐|1
pepper|胡椒|1
snack|点心|1
yoghurt|酸奶|1
strawberry|草莓|1
fork|餐叉|1
spoon|勺子|1
chopsticks|筷子|1
meal|一餐|1
taste|味道；品尝|1
smell|气味；闻|1
`),
      parseTopic('flyers', 6, '职业与活动', `
actor|演员|1
artist|艺术家|1
astronaut|宇航员|1
designer|设计师|1
engineer|工程师|1
fire fighter|消防员|1
mechanic|机械维修工|1
photographer|摄影师|1
singer|歌手|1
waiter|服务员|1
business|商业|1
factory|工厂|1
museum|博物馆|1
theatre|剧院|1
concert|音乐会|1
festival|节日|1
competition|比赛|1
team|队伍|1
prize|奖品|1
winner|获胜者|1
`),
      parseTopic('flyers', 7, '兴趣与科技', `
chess|国际象棋|1
cartoon|动画片|1
channel|频道|1
programme|节目（美式 program）|1
magazine|杂志|1
puzzle|谜题|1
quiz|小测验|1
drum|鼓|1
violin|小提琴|1
instrument|乐器|1
volleyball|排球|1
golf|高尔夫球|1
tent|帐篷|1
online|在线的|1
wifi|无线网络|1
rocket|火箭|1
spaceship|宇宙飞船|1
engine|发动机|1
wheel|轮子|1
`),
      parseTopic('flyers', 8, '身体与服装', `
elbow|肘|1
finger|手指|1
toe|脚趾|1
knee|膝盖|1
bandage|绷带|1
x-ray|X光检查|1
uniform|制服|1
trainers|运动鞋|1
belt|腰带|1
bracelet|手链|1
ring|戒指|1
sunglasses|太阳镜|1
costume|戏服|1
gold|金色；黄金|1
silver|银色；白银|1
stripe|条纹|1
`),
      parseTopic('flyers', 9, '动作与描述', `
collect|收集|1
decide|决定|1
describe|描述|1
explain|解释|1
finish|完成|1
follow|跟随|1
forget|忘记|1
happen|发生|1
join|加入|1
meet|遇见|1
remember|记得|1
repair|修理|1
search|寻找|1
send|发送|1
share|分享|1
travel|旅行|1
understand|理解|1
wonderful|精彩的|1
interesting|有趣的|1
exciting|令人兴奋的|1
surprised|惊讶的|1
possible|可能的|1
impossible|不可能的|1
special|特别的|1
enough|足够的|1
`),
      parseTopic('flyers', 10, '时间与叙事', `
January|一月|1
February|二月|1
March|三月|1
April|四月|1
May|五月|1
June|六月|1
July|七月|1
August|八月|1
September|九月|1
October|十月|1
November|十一月|1
December|十二月|1
spring|春天|1
summer|夏天|1
autumn|秋天（美式 fall）|1
winter|冬天|1
century|世纪|1
minute|分钟|1
tomorrow|明天|1
tonight|今晚|1
soon|很快|1
already|已经|1
still|仍然|1
yet|还；尚|1
while|当……时|1
until|直到|1
at last|终于|1
`),
    ],
  },
  {
    id: 'ket',
    name: 'KET',
    cefr: 'A2 Key',
    goal: '扩展真实生活交际、简短邮件、通知、阅读和口语表达。',
    topics: [
      parseTopic('ket', 1, '教育与职业', `
course|课程|1
class|班级；课|1
college|学院|0
training|培训|1
skill|技能|1
grade|成绩|1
mark|分数|1
result|结果|1
report|报告|1
note|笔记|1
review|复习；评论|1
study|学习|1
learn|学习|1
teach|教|1
prepare|准备|1
pass|通过|1
fail|未通过|1
job|工作|1
office|办公室|1
manager|经理|1
worker|工人|1
assistant|助手|1
company|公司|1
meeting|会议|1
`),
      parseTopic('ket', 2, '出行与公共服务', `
abroad|在国外|1
arrive|到达|1
depart|出发|1
departure|出发|1
arrival|到达|1
airport|机场|0
platform|站台|1
railway|铁路|1
underground|地铁|1
journey|旅程|0
trip|短途旅行|1
flight|航班|1
guide|向导；指南|1
tourist|游客|1
reception|接待处|1
book|预订|0
reservation|预订|1
single|单程的；单个的|1
return|往返；返回|1
route|路线|1
delay|延误|1
cancel|取消|1
centre|中心|0
information desk|咨询台|1
`),
      parseTopic('ket', 3, '购物与金钱', `
price|价格|1
cost|花费；费用|1
cash|现金|1
change|零钱；改变|1
receipt|收据|1
bill|账单|1
customer|顾客|1
shop assistant|店员|1
size|尺码|1
cheap|便宜的|1
expensive|昂贵的|1
special offer|特价优惠|1
sale|促销；销售|1
pay|付款|1
spend|花费|1
save|节省|1
order|订购|1
online shopping|网上购物|1
market|市场|0
quality|质量|1
available|可获得的|1
borrow|借入|1
lend|借出|1
`),
      parseTopic('ket', 4, '饮食与健康', `
menu|菜单|1
dish|菜肴|1
recipe|食谱|1
ingredient|食材|1
fresh|新鲜的|1
delicious|美味的|1
healthy|健康的|1
diet|日常饮食|1
vegetarian|素食的；素食者|1
salad|沙拉|0
dessert|甜点|1
main course|主菜|1
breakfast|早餐|0
appointment|预约|1
patient|病人|1
health|健康|1
exercise|锻炼|1
rest|休息|1
feel better|感觉好些|1
problem|问题|1
accident|意外|1
clinic|诊所|1
`),
      parseTopic('ket', 5, '住房与城市', `
apartment|公寓|1
flat|公寓|1
rent|租金；租用|1
neighbour|邻居|1
neighbourhood|街区|1
area|区域|1
entrance|入口|0
exit|出口|0
ground floor|底层|1
building|建筑|0
corner|拐角|1
crossing|路口|1
library|图书馆|0
post office|邮局|1
museum|博物馆|0
public|公共的|1
local|当地的|1
quiet|安静的|0
comfortable|舒适的|1
modern|现代的|1
tidy|整洁的|1
repair|修理|0
`),
      parseTopic('ket', 6, '交流与媒体', `
message|消息|0
text|短信；文本|1
email|电子邮件|0
call|打电话|1
reply|回复|1
contact|联系|1
address|地址|0
website|网站|0
download|下载|1
upload|上传|1
password|密码|1
screen|屏幕|0
keyboard|键盘|1
printer|打印机|1
news|新闻|1
article|文章|1
magazine|杂志|0
advertisement|广告|1
notice|通知|1
sign|标志|1
programme|节目|0
photograph|照片|1
interview|采访；面试|1
`),
      parseTopic('ket', 7, '兴趣与社会', `
hobby|爱好|1
club|俱乐部|1
member|成员|1
activity|活动|1
event|活动；事件|1
match|比赛|1
race|竞赛|1
competition|比赛|0
festival|节日|0
performance|表演|1
concert|音乐会|0
exhibition|展览|1
team|队伍|0
practice|练习|0
prefer|更喜欢|1
enjoy|享受|1
invite|邀请|0
invitation|邀请|1
accept|接受|1
refuse|拒绝|1
agree|同意|1
suggest|建议|1
plan|计划|1
decide|决定|0
`),
      parseTopic('ket', 8, '描述与情绪', `
afraid|害怕的|1
excited|兴奋的|1
worried|担心的|1
pleased|高兴的|1
interested|感兴趣的|1
bored|无聊的|1
tired|疲惫的|1
surprised|惊讶的|0
friendly|友好的|1
polite|礼貌的|1
kind|善良的|1
clever|聪明的|1
important|重要的|1
useful|有用的|1
popular|受欢迎的|1
famous|著名的|1
different|不同的|0
similar|相似的|1
correct|正确的|1
wrong|错误的|1
perfect|完美的|1
necessary|必要的|1
`),
      parseTopic('ket', 9, '环境与天气', `
weather|天气|0
temperature|温度|0
cloudy|多云的|0
storm|暴风雨|0
forecast|预报|1
sunshine|阳光|1
island|岛|0
forest|森林|0
hill|小山|1
coast|海岸|1
beach|海滩|1
rubbish|垃圾|1
recycle|回收利用|1
nature|自然|1
wild|野生的|1
protect|保护|1
environment|环境|0
plant|植物|0
energy|能源|1
air|空气|1
`),
      parseTopic('ket', 10, '连接词与常用动词', `
although|虽然|1
however|然而|1
because of|因为|1
so that|以便|1
if|如果|1
unless|除非|1
during|在……期间|1
since|自从；因为|1
for example|例如|1
at least|至少|1
instead|代替；反而|1
perhaps|或许|1
probably|很可能|1
exactly|确切地|1
especially|尤其|1
almost|几乎|1
improve|改善|1
continue|继续|1
explain|解释|0
describe|描述|0
compare|比较|1
remember|记得|0
forget|忘记|0
promise|承诺|1
hope|希望|1
believe|相信|1
`),
    ],
  },
  {
    id: 'pet',
    name: 'PET',
    cefr: 'B1',
    goal: '理解较长文本，表达个人观点、原因、建议、经历及较复杂的社会话题。',
    topics: [
      parseTopic('pet', 1, '教育与成长', `
education|教育|1
achievement|成就|1
qualification|资格；学历|1
knowledge|知识|1
experience|经验；经历|1
ability|能力|1
progress|进步|1
research|研究|1
concentrate|集中注意力|1
develop|发展|1
improve|提高|0
revise|复习|1
assessment|评估|1
instruction|指示|1
examination|考试|1
certificate|证书|1
graduate|毕业；毕业生|1
opportunity|机会|1
challenge|挑战|1
successful|成功的|1
independent|独立的|1
responsibility|责任|1
effort|努力|1
`),
      parseTopic('pet', 2, '工作与组织', `
career|职业生涯|1
profession|职业|1
employer|雇主|1
employee|雇员|1
employment|就业|1
application|申请|1
apply|申请|1
interview|面试|0
salary|薪水|1
department|部门|1
organisation|组织（美式 organization）|1
colleague|同事|1
professional|专业的|1
industry|行业|1
position|职位|1
task|任务|1
manage|管理|1
arrange|安排|1
achieve|实现|1
provide|提供|1
require|要求|1
support|支持|1
decision|决定|1
`),
      parseTopic('pet', 3, '旅行与社会生活', `
destination|目的地|1
accommodation|住宿|1
transport|交通运输|1
departure|出发|0
arrival|到达|0
reservation|预订|0
arrival hall|到达大厅|1
departure lounge|候机厅|1
connection|连接；换乘|1
delay|延误|0
cancel|取消|0
abroad|在国外|0
foreign|外国的|1
culture|文化|1
tradition|传统|1
custom|习俗|1
community|社区|1
population|人口|1
citizen|公民|1
resident|居民|1
public transport|公共交通|1
convenient|便利的|1
distance|距离|1
`),
      parseTopic('pet', 4, '健康与生活方式', `
symptom|症状|1
treatment|治疗|1
recover|恢复|1
appointment|预约|0
fitness|健康体能|1
balanced diet|均衡饮食|1
nutrition|营养|1
healthy lifestyle|健康生活方式|1
habit|习惯|1
stress|压力|1
relax|放松|1
mental|心理的|1
physical|身体的|1
prevent|预防|1
reduce|减少|1
benefit|益处|1
effect|影响|1
cause|原因；引起|1
condition|状况|1
illness|疾病|1
medical|医疗的|1
advice|建议|1
`),
      parseTopic('pet', 5, '环境与科技', `
pollution|污染|1
climate|气候|1
climate change|气候变化|1
global|全球的|1
wildlife|野生动物|1
species|物种|1
natural resource|自然资源|1
energy|能源|0
electricity|电力|1
recycling|回收利用|1
waste|废弃物；浪费|1
environmental|环境的|1
protect|保护|0
damage|损害|1
technology|技术|1
invention|发明|1
device|设备|1
equipment|设备|1
digital|数字的|1
software|软件|1
network|网络|1
communicate|交流|1
access|访问；获取|1
discover|发现|1
`),
      parseTopic('pet', 6, '媒体与娱乐', `
audience|观众|1
performance|表演|0
performer|表演者|1
entertainment|娱乐|1
documentary|纪录片|1
programme|节目|0
advertising|广告活动|1
advertisement|广告|0
journalist|记者|1
headline|标题|1
publish|出版|1
publication|出版物|1
review|评论|0
novel|小说|1
character|人物；性格|1
plot|情节|1
scene|场景|1
director|导演|1
actor|演员|0
creative|有创造力的|1
imagination|想象力|1
exhibition|展览|0
`),
      parseTopic('pet', 7, '消费与服务', `
consumer|消费者|1
product|产品|1
service|服务|1
purchase|购买|1
discount|折扣|1
refund|退款|1
exchange|交换|1
complaint|投诉|1
complain|投诉|1
advertise|做广告|1
brand|品牌|1
quality|质量|0
value|价值|1
budget|预算|1
afford|负担得起|1
charge|收费|1
delivery|配送|1
package|包裹；包装|1
offer|提供；优惠|1
choice|选择|1
option|选项|1
convenience|便利|1
`),
      parseTopic('pet', 8, '情绪与人际', `
anxious|焦虑的|1
disappointed|失望的|1
delighted|非常高兴的|1
embarrassed|尴尬的|1
confident|自信的|1
proud|自豪的|1
patient|耐心的|0
generous|慷慨的|1
honest|诚实的|1
reliable|可靠的|1
relationship|关系|1
relative|亲属|1
generation|一代人|1
friendship|友谊|1
respect|尊重|1
trust|信任|1
apologise|道歉（美式 apologize）|1
persuade|说服|1
encourage|鼓励|1
recommend|推荐|1
discuss|讨论|1
argue|争论|1
agree|同意|0
disagree|不同意|1
`),
      parseTopic('pet', 9, '观点与逻辑', `
opinion|观点|1
reason|原因|1
argument|论点；争论|1
advantage|优点|1
disadvantage|缺点|1
solution|解决办法|1
issue|议题|1
purpose|目的|1
method|方法|1
example|例子|0
evidence|证据|1
result|结果|0
consequence|后果|1
difference|差异|1
similarity|相似之处|1
consider|考虑|1
compare|比较|0
include|包括|1
depend on|取决于|1
seem|似乎|1
however|然而|0
therefore|因此|1
although|虽然|0
in addition|此外|1
on the other hand|另一方面|1
as a result|结果|1
for instance|例如|1
in my opinion|在我看来|1
`),
      parseTopic('pet', 10, '常用进阶动词与搭配', `
avoid|避免|1
admit|承认|1
allow|允许|1
appear|出现；似乎|1
attend|参加|1
behave|表现|1
belong to|属于|1
complete|完成|1
connect|连接|1
contain|包含|1
contribute|贡献|1
create|创造|1
deal with|处理|1
explain|解释|0
express|表达|1
fail|失败|0
imagine|想象|1
influence|影响|1
introduce|介绍|1
maintain|维持|1
mention|提到|1
notice|注意到|0
organise|组织|1
participate|参加|1
prefer|更喜欢|0
realise|意识到（美式 realize）|1
recognise|认出（美式 recognize）|1
refuse|拒绝|0
replace|替换|1
solve|解决|1
suggest|建议|0
take part in|参加|1
turn out|结果是|1
work out|想出；解决|1
`),
    ],
  },
];

export function cambridgeLevelById(id: string | undefined): CambridgeLevel | undefined {
  return CAMBRIDGE_LEVELS.find((level) => level.id === id);
}

export function cambridgeWordsForTopic(topic: CambridgeTopic, newOnly: boolean): WordEntry[] {
  return (newOnly ? topic.words.filter((w) => w.isNew) : topic.words).map((w) => ({ en: w.en, zh: w.zh }));
}

export function cambridgeWordsForLevel(level: CambridgeLevel, newOnly: boolean): WordEntry[] {
  const seen = new Set<string>();
  const list: WordEntry[] = [];
  for (let i = 0; i < level.topics.length; i++) {
    const words = cambridgeWordsForTopic(level.topics[i], newOnly);
    for (let j = 0; j < words.length; j++) {
      const key = words[j].en.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(words[j]);
    }
  }
  return list;
}

export function cambridgeTopicToWordList(level: CambridgeLevel, topic: CambridgeTopic, newOnly: boolean): WordList {
  return {
    id: topic.id + (newOnly ? ':new' : ''),
    name: `${level.name} · ${topic.name}`,
    grade: level.id === 'ket' || level.id === 'pet' ? '初中' : '小学',
    unit: `${level.cefr}${newOnly ? ' · 仅新词' : ''}`,
    words: cambridgeWordsForTopic(topic, newOnly),
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  };
}

export function cambridgeLevelToWordList(level: CambridgeLevel, newOnly: boolean): WordList {
  return {
    id: `builtin-cambridge-${level.id}-all` + (newOnly ? ':new' : ''),
    name: `${level.name} 整册综合`,
    grade: level.id === 'ket' || level.id === 'pet' ? '初中' : '小学',
    unit: `${level.cefr}${newOnly ? ' · 仅新词' : ' · 全部主题'}`,
    words: cambridgeWordsForLevel(level, newOnly),
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  };
}
