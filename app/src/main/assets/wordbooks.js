'use strict';
const bookFilters={
 all:'全部',learned:'已学',new:'未学',learning:'待巩固',slashed:'已跳过',favorites:'收藏',weak:'薄弱词'
};
function personalBooks(){return state.wordBooks||=[]}
function bookCreationForm(){
 return '<form class="wordbook-create"><label>新建词本 <input name="name" maxlength="36" required></label>'+
  '<button type="submit">新建</button></form>';
}
function bindBookCreation(dlg,onCreate){
 const form=dlg.querySelector('.wordbook-create');
 form.onsubmit=event=>{
  event.preventDefault();
  const name=form.elements.name.value.trim().normalize('NFC');
  if(!name)return;
  const status=dlg.querySelector('.message');
  if(personalBooks().some(book=>fold(book.name)===fold(name))){status.textContent='已经有同名词本。';return}
  const book={id:crypto.randomUUID(),name,words:[]};
  personalBooks().push(book);save();
  form.reset();status.textContent='已新建「'+name+'」。';onCreate(book);
 };
}
function addWordToBook(i){
 const dlg=overlay('加入自建词本',bookCreationForm()+'<div class="wordlist personal-book-list"></div>');
 const list=dlg.querySelector('.personal-book-list');
 function draw(){
  list.innerHTML=personalBooks().map(book=>{
   const exists=book.words.includes(i);
   return '<button data-add-book="'+book.id+'" '+(exists?'disabled':'')+'>'+esc(book.name)+(exists?' · 已加入':'')+'</button>';
  }).join('')||'<p class="tiny">先为这个专题新建词本。</p>';
 }
 function add(book){
  if(book.words.includes(i))return;
  book.words.push(i);save();
  const status=dlg.querySelector('.message'),undo=document.createElement('button');
  undo.type='button';undo.textContent='撤销';
  status.replaceChildren('已加入「'+book.name+'」。 ',undo);
  undo.onclick=()=>{
   book.words=book.words.filter(word=>word!==i);save();draw();
   status.textContent='已撤销加入「'+book.name+'」。';
  };
  draw();
 }
 bindBookCreation(dlg,add);
 list.onclick=event=>{
  const button=event.target.closest('[data-add-book]');
  const book=button&&personalBooks().find(b=>b.id===button.dataset.addBook);
  if(book)add(book);
 };
 draw();
}
function browseWords(initial='all'){
 let filter=initial===true?'favorites':initial,limit=60;
 const dlg=overlay('单词本','<div class="wordbook-status filters" aria-label="学习状态"></div>'+
  '<input type="search" class="searchbox" aria-label="搜索词本" placeholder="查德语或中文">'+
  '<div class="wordbook-tools"><label>自建词本 <select class="personal-book-select"><option value="">选择词本</option></select></label>'+
  '<details class="wordbook-new"><summary>新建词本</summary>'+bookCreationForm()+'</details></div>'+
  '<div class="actions"><button class="practice-list primary">练习筛选结果</button>'+
  '<button class="practice-list-reverse">中文选词</button></div>'+
  '<p class="tiny wordbook-count" role="status"></p><div class="wordlist"></div><button class="more">显示更多</button>');
 const input=dlg.querySelector('.searchbox'),list=dlg.querySelector('.wordlist'),more=dlg.querySelector('.more');
 const favorites=()=>state.stars||{};
 const personal=()=>personalBooks().find(book=>book.id===filter);
 function matching(){
  const book=personal(),q=fold(input.value.trim());
  const weak=new Set(Object.keys(trainingSkills).flatMap(skill=>weakIds(skill,null,ids)));
  const groups={
   all:()=>true,learned:hasLearned,new:needsNew,learning:inLearning,
   slashed:i=>state.marks[i]===2,favorites:i=>favorites()[i],weak:i=>weak.has(i)
  };
  const candidates=book?book.words:ids.filter(groups[filter]||groups.all);
  return prioritySort(candidates.filter(i=>words[i]&&(fold(words[i].w).includes(q)||words[i].m.includes(q))));
 }
 function draw(reset=false){
  if(reset)limit=60;
  const book=personal(),matches=matching();
  const lookupSaved=filter==='favorites'?Object.keys(state.lookupStars||{}).filter(w=>fold(w).includes(fold(input.value.trim()))):[];
  dlg.querySelector('.wordbook-status').innerHTML=Object.entries(bookFilters).map(([id,label])=>
   '<button data-book-filter="'+id+'" aria-pressed="'+(filter===id)+'">'+label+'</button>').join('');
  const select=dlg.querySelector('.personal-book-select');
  select.innerHTML='<option value="">选择词本</option>'+personalBooks().map(item=>
   '<option value="'+item.id+'">'+esc(item.name)+'</option>').join('');
  select.value=book?.id||'';
  dlg.querySelector('.wordbook-count').textContent=(book?book.name+' · ':'')+matches.length+' 个可浏览的词条'+
   (lookupSaved.length?' · '+lookupSaved.length+' 个词典收藏':'');
  const enabled=matches.some(i=>drillEligible(i,'text'));
  dlg.querySelector('.practice-list').disabled=!enabled;
  dlg.querySelector('.practice-list-reverse').disabled=!enabled;
  list.innerHTML=lookupSaved.map(w=>'<button data-lookup="'+esc(w)+'">'+esc(w)+'</button>').join('')+
   (matches.slice(0,limit).map(i=>'<div class="book-word-row"><button data-word="'+i+'"><b lang="de">'+esc(words[i].w)+
    '</b>'+wordBadge(i)+'<br>'+esc(words[i].m)+'</button>'+
    (book?'<button data-remove-book-word="'+i+'" aria-label="从此词本移除 '+esc(words[i].w)+'">移除</button>':'')+
    (state.marks[i]===2?'<button data-restore-book-word="'+i+'">恢复学习</button>':'')+'</div>').join('')||
    (lookupSaved.length?'':'<p class="tiny">当前没有匹配词条。</p>'));
  more.hidden=limit>=matches.length;
 }
 dlg.querySelector('.wordbook-status').onclick=event=>{
  const button=event.target.closest('[data-book-filter]');
  if(button){filter=button.dataset.bookFilter;draw(true)}
 };
 dlg.querySelector('.personal-book-select').onchange=event=>{filter=event.target.value||'all';draw(true)};
 bindBookCreation(dlg,book=>{filter=book.id;input.value='';dlg.querySelector('.wordbook-new').open=false;draw(true)});
 list.addEventListener('click',event=>{
  const remove=event.target.closest('[data-remove-book-word]'),restore=event.target.closest('[data-restore-book-word]');
  const book=personal();
  if(remove&&book){if(!confirm('将这个词从当前词本移除？原词库和学习进度会保留。'))return;book.words=book.words.filter(i=>i!==Number(remove.dataset.removeBookWord));save();draw()}
  if(restore){
   if(!confirm('将这个词恢复到学习队列？它的掌握记录和复习安排会重置。'))return;
   const i=Number(restore.dataset.restoreBookWord);
   delete state.marks[i];delete state.learned[i];resetSchedule(i);save();draw();home();
  }
 });
 function practice(mode){
  const queue=matching().filter(i=>drillEligible(i,mode));
  closeOverlay();startTargetPractice(queue,mode);
  if(state.round){state.round.returnBookFilter=filter;save()}
 }
 dlg.querySelector('.practice-list').onclick=()=>practice('text');
 dlg.querySelector('.practice-list-reverse').onclick=()=>practice('reverse');
 input.oninput=()=>draw(true);
 more.onclick=()=>{limit+=60;draw()};
 draw();
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-add-to-wordbook]');
 if(button)addWordToBook(Number(button.dataset.addToWordbook));
});
