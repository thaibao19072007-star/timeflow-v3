/* Deterministic offline command planner. No network, eval or implicit execution. */
(function(root){'use strict';
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
const fail=error=>({error});const pad=n=>String(n).padStart(2,'0');
function parse(raw,s,C,now=new Date()){
 const original=String(raw||'').normalize('NFC').trim().replace(/\s+/g,' '),q=norm(original),today=C.day(now),ms=now.getTime(),p=s.premium;
 if(!/^(nhac (?:minh |toi )|tao (?:lich|deadline|bao gio|cong viec) |bat dau (?:pomodoro|focus)|danh dau )/.test(q))return null;
 if(/[;\n]|\b(?:roi|sau do|dong thoi)\b/.test(q))return fail('Mỗi lần chỉ thực hiện một lệnh.');
 let m=q.match(/^bat dau (?:pomodoro|focus) (\d{1,3}) phut$/);
 if(m){const minutes=+m[1];if(minutes<1||minutes>120)return fail('Chọn từ 1–120 phút, nhớ nghỉ giữa các phiên.');if(s.timer.end>ms)return fail('Đang có phiên Focus. Dừng phiên hiện tại trước.');return {kind:'focus',minutes,summary:`Bắt đầu Focus ${minutes} phút`};}
 m=q.match(/^danh dau (.+?) (?:da )?hoan thanh$/);
 if(m){const name=m[1],rows=[...s.tasks.filter(x=>!x.done).map(x=>({x,type:'task'})),...p.deadlines.filter(x=>!x.done).map(x=>({x,type:'deadline'}))].filter(({x})=>norm(x.title)===name);if(rows.length!==1)return fail(rows.length?'Có nhiều mục trùng tên. Hãy đánh dấu trong Lịch hoặc Deadline.':'Không tìm thấy mục chưa hoàn thành có tên chính xác.');const {x,type}=rows[0];return {kind:'complete',type,id:x.id,title:x.title,summary:`Hoàn thành ${x.title} · ${x.date} ${x.time}`};}
 m=q.match(/^(nhac (?:minh |toi )|tao bao gio )(.+) sau (\d{1,3}) phut$/);
 let kind,title,date,time,duration;
 if(m){kind='alarm';title=original.slice(m[1].length,m[1].length+m[2].length);const n=+m[3];if(n<1||n>720)return fail('Nhắc nhanh từ 1–720 phút.');const d=new Date(Math.ceil((ms+n*60000)/60000)*60000);date=C.day(d);time=pad(d.getHours())+':'+pad(d.getMinutes());}
 else {
 m=q.match(/^(nhac (?:minh |toi )|tao bao gio |tao lich |tao cong viec |tao deadline )(.+?) (hom nay|ngay mai|ngay kia|\d{4}-\d{2}-\d{2}) (?:luc )?(\d{1,2})(?::(\d{2})| gio(?: (\d{1,2})(?: phut)?)?)?(?: (sang|chieu|toi))?(?: trong (\d{1,3}) phut)?$/);
 if(!m)return fail('Chưa rõ lệnh. Ví dụ: “Nhắc mình nộp bài ngày mai lúc 20:00” hoặc “Tạo lịch học Python ngày mai lúc 19:00 trong 45 phút”.');
 kind=m[1].includes('deadline')?'deadline':m[1].includes('lich')||m[1].includes('cong viec')?'task':'alarm';title=original.slice(m[1].length,m[1].length+m[2].length);date=m[3]==='hom nay'?today:m[3]==='ngay mai'?C.plus(today,1):m[3]==='ngay kia'?C.plus(today,2):m[3];let h=+m[4],min=+(m[5]||m[6]||0);if(m[7]){if(h<1||h>12)return fail('Giờ sáng/chiều/tối phải từ 1–12.');h=h%12+(m[7]==='sang'?0:12);}if(h>23||min>59)return fail('Giờ không hợp lệ.');time=pad(h)+':'+pad(min);duration=m[8]?+m[8]:60;if(kind!=='task'&&m[8])return fail('Thời lượng chỉ dùng với lệnh tạo lịch.');if(kind==='task'&&(duration<1||duration>180))return fail('Chọn thời lượng 1–180 phút.');
 }
 if(!title?.trim()||title.length>100)return fail('Tên cần từ 1–100 ký tự.');const at=C.stamp({date,time});if(!Number.isFinite(at)||C.day(new Date(at))!==date||at<=ms)return fail('Chọn ngày giờ hợp lệ trong tương lai.');
 if(at>ms+365*86400000)return fail('Chọn thời điểm trong 365 ngày tới.');
 const item={title,date,time};if(kind==='task'){item.duration=duration;item.category='Học tập';item.remind=0;item.priority='normal';item.note='';item.fired=false;}
 if(kind==='deadline'){item.kind='deadline';item.notify=true;}
 const warnings=[];if(C.quietAt(at,p.quiet))warnings.push('Trong giờ yên tĩnh: có thể không phát nhắc.');if(kind==='task'&&C.conflicts(s.tasks,item).length)warnings.push('Trùng lịch hiện có.');if(at>ms+90*86400000)warnings.push('Ngoài cửa sổ đồng bộ Web Push 90 ngày.');
 return {kind,item,warnings,summary:`${kind==='task'?'Tạo lịch':kind==='deadline'?'Tạo deadline':'Tạo báo giờ'}: ${title} · ${date} ${time}${kind==='task'?' · '+duration+' phút':''}`};
}
function apply(plan,s,C,now,id){if(!plan||plan.error)throw Error('Lệnh không hợp lệ');const next=JSON.parse(JSON.stringify(s)),p=next.premium,ms=now.getTime();if(plan.kind==='focus'){if(next.timer.end>ms)throw Error('Đang có phiên Focus.');next.timer={minutes:plan.minutes,left:plan.minutes*60,end:ms+plan.minutes*60000,mode:'focus',category:p.focusCategory,logged:false};}
 else if(plan.kind==='complete'){const arr=plan.type==='task'?next.tasks:p.deadlines,x=arr.find(x=>x.id===plan.id&&!x.done&&x.title===plan.title);if(!x)throw Error('Mục đã thay đổi. Hãy hỏi lại.');x.done=true;}
 else {if(!['task','deadline','alarm'].includes(plan.kind))throw Error('Lệnh không hỗ trợ');const arr=plan.kind==='task'?next.tasks:plan.kind==='deadline'?p.deadlines:p.standalone,limit=plan.kind==='alarm'?500:plan.kind==='deadline'?1000:10000;if(arr.length>=limit)throw Error('Đã đạt giới hạn lưu trữ.');if(C.stamp(plan.item)<=ms)throw Error('Thời điểm đã qua. Hãy hỏi lại.');if(arr.some(x=>!x.done&&x.title===plan.item.title&&x.date===plan.item.date&&x.time===plan.item.time))throw Error('Mục này đã tồn tại.');if(plan.kind==='task'&&C.conflicts(arr,plan.item).length&&!plan.warnings.includes('Trùng lịch hiện có.'))throw Error('Lịch đã thay đổi và bị trùng. Hãy hỏi lại.');arr.push({...plan.item,id,done:false});}return next;}
const api={parse,apply};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TFAgent=api;
})(globalThis);
