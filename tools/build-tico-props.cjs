'use strict';
// Gera um atlas autocontido a partir do sprite canônico do site.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../apps/website/assets');
const sprite=fs.readFileSync(path.join(root,'icons/tico.svg'),'utf8');
const model=fs.readFileSync(path.join(root,'js/pages/tico-model.js'),'utf8');
const ids=JSON.parse(model.match(/const propTiles=(\[.*?\]);/)[1]);
const defs=[],tiles=[];
for(const [i,id] of ids.entries()){
  const x=i%5*128,y=Math.floor(i/5)*128;
  let body;
  if(id==='shield-large'){
    body='<path d="M64 6Q91 23 119 26V60Q117 103 64 122Q11 103 9 60V26Q37 23 64 6Z" fill="#11583f" stroke="#adffda" stroke-width="4"/><path d="M64 12Q38 27 15 30V60Q16 95 64 115Z" fill="#a1ffdc" opacity=".22"/><path d="m39 63 16 16 31-34" fill="none" stroke="#edfff6" stroke-linecap="round" stroke-linejoin="round" stroke-width="8"/>';
  }else if(id==='sparkle'){
    body='<path d="M64 5 76 48 121 64 76 79 64 123 51 79 7 64 51 48Z" fill="#ffe8a3" stroke="#fff5d4" stroke-width="3"/>';
  }else{
    const symbol=sprite.match(new RegExp('<symbol id="'+id+'"[^>]*>[\\s\\S]*?<\\/symbol>'));
    if(!symbol)throw Error('Ícone canônico ausente: '+id);
    defs.push(symbol[0]);
    const gold=['trophy','medal'].includes(id);
    const colors=gold?['#432f14','#ffdb90','#ffdd8f']:['#14372b','#a9fcd2','#adffd5'];
    body='<rect x="7" y="7" width="114" height="114" rx="'+(id==='search'?56:33)+'" fill="'+colors[0]+'" stroke="'+colors[1]+'" stroke-width="4"/><use href="#'+id+'" x="24" y="24" width="80" height="80" color="'+colors[2]+'"/>';
  }
  tiles.push('<g transform="translate('+x+' '+y+')">'+body+'</g>');
}
function buildTicoProps(output=path.join(root,'tico-props.svg')){fs.writeFileSync(output,'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="512" viewBox="0 0 640 512"><defs>'+defs.join('')+'</defs>'+tiles.join('')+'</svg>\n');}
module.exports={buildTicoProps};
if(require.main===module)buildTicoProps();
