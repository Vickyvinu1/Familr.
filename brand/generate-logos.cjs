const fs=require('fs'),sharp=require('sharp')
const green='#203F2B',clay='#BF5029',cream='#F8F6F1',sun='#FFD29B'
let arch=(a,b)=>`<path fill="${a}" d="M0 114V50a50 50 0 0 1 100 0v66H64C89 89 19 88 82 65C-11 76 79 90 0 114Z"/><circle cx="50" cy="36" r="15" fill="${b}"/>`
let word=c=>`<g fill="${c}" fill-rule="evenodd"><path d="M6 94V48H0V39H6V29Q6 6 31 15L29 24Q16 19 16 30V39H30V48H16V94Z M35 43Q76 25 76 58V94H66V87C52 104 30 94 32 77Q34 57 66 61Q67 41 38 52ZM66 69Q42 65 42 78C42 92 66 88 66 72Z M90 94V39H100V47Q116 28 130 47C143 30 167 37 167 59V94H157V60C157 41 134 43 134 61V94H124V60C124 41 100 43 100 61V94Z M181 39H191V94H181Z M206 14H216V94H206Z M231 94V39H241V49Q247 34 263 39L260 49Q241 44 241 67V94Z"/><circle cx="186" cy="23" r="6.5"/></g>`
function make(n,w,h,body){let s=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;fs.writeFileSync('assets/'+n+'.svg',s);sharp(Buffer.from(s),{density:288}).png().toFile('assets/'+n+'.png')}
let bg=(w,h,c,r=0)=>`<rect width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
make('primary',385,116,arch(clay,sun)+'<g transform="translate(122 5)">'+word(green)+'</g>')
make('symbol',100,116,arch(clay,sun))
make('app-icon',160,160,bg(160,160,sun)+'<g transform="translate(30 22)">'+arch(clay,sun)+'</g>')
make('stacked',263,225,'<g transform="translate(81.5 0)">'+arch(clay,sun)+'</g><g transform="translate(0 123)">'+word(green)+'</g>')
for(let [n,c,b] of [['reverse',cream,green],['one-ink',green,cream]])make(n,445,176,bg(445,176,b)+'<g transform="translate(30 30)">'+arch(c,b)+'<g transform="translate(122 5)">'+word(c)+'</g></g>')
make('palette',600,70,[green,clay,sun,cream,'#315C4C','#DCE8D9','#F5D8C7','#F5E6B8','#E6E0F0','#292B27'].map((c,i)=>`<rect x="${i*60}" width="56" height="68" rx="6" fill="${c}"/>`).join(''))
