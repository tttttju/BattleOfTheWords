const sample=import.meta.glob<string>('../../production/prototypes/first-heroes/art/libai-*.webp',{eager:true,import:'default'});
const series=import.meta.glob<string>('../../production/prototypes/poets/art/*.webp',{eager:true,import:'default'});
export function poetArt(id:string,pose:string){
  const key=id+'-'+pose+'.webp';
  return id==='libai'?sample['../../production/prototypes/first-heroes/art/'+key]:
    series['../../production/prototypes/poets/art/'+key] || '';
}
