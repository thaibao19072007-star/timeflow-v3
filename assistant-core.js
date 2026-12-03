/* TimeFlow Voice Assistant: deterministic, read-only local question answering. */
(function(root){'use strict';
const norm=s=>String(s??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9+:/\s-]/g,' ').replace(/\s+/g,' ').trim();
const has=(s,...v)=>v.some(x=>(' '+s+' ').includes(' '+x+' '));
const fmt=d=>d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4);
const dur=m=>`${Math.floor(m/60)?Math.floor(m/60)+' giờ ':''}${m%60?m%60+' phút':m===0?'0 phút':''}`.trim();
const list=(rows,fn)=>rows.slice(0,8).map(fn).join('\n')+(rows.length>8?'\nCòn '+(rows.length-8)+' mục khác.':'');
function answer(raw,s,C,now=new Date()){
 const q=norm(raw),today=C.day(now),ms=now.getTime(),p=s.premium||{},tasks=s.tasks||[],date=C.plus(today,has(q,'ngay kia','mot ngay nua')?2:has(q,'ngay mai','mai')?1:has(q,'hom qua')?-1:0);
 const range=has(q,'tuan nay','tuan toi','tuan sau');let from=date,to=date;
 if(range){const mon=C.plus(today,-((now.getDay()+6)%7)+(has(q,'tuan toi','tuan sau')?7:0));from=mon;to=C.plus(mon,6)}
 const scope=range?`từ ${fmt(from)} đến ${fmt(to)}`:fmt(date);
 const explicit=range||has(q,'hom nay','ngay mai','mai','ngay kia','hom qua');
 const inRange=x=>x.date>=from&&x.date<=to;const sorted=a=>[...a].sort((a,b)=>C.stamp(a)-C.stamp(b));
 const taskLine=x=>`${range?fmt(x.date)+' · ':''}${x.time} — ${x.title} (${dur(x.duration)})${x.done?' · đã xong':''}`;
 const deadLine=x=>`${fmt(x.date)} ${x.time} — ${x.title}${C.stamp(x)<ms?' · quá hạn':''}`;
 if(!q)return 'Bạn hãy nhập câu hỏi hoặc bấm micro.';
 if(/\b\d{1,4}[/-]\d{1,2}\b/.test(q)||has(q,'thang nay','thang sau','thang toi'))return 'Bản này hỗ trợ hôm nay, ngày mai, ngày kia, hôm qua, tuần này và tuần sau. Để xem ngày cụ thể, mở mục Lịch.';
 if(has(q,'xoa','sua','tao','them','dat','doi','huy','chuyen','danh dau','bat','tat')&&!has(q,'da dat','da hoan thanh','da xong','dat muc tieu','da bat','da tat','dang bat','dang tat','bat dau','gio dat'))return 'Phiên bản này chỉ đọc dữ liệu. Bạn có thể tạo, sửa hoặc xóa trong các mục Lịch, Deadline và Reminder Pro.';
 if(has(q,'gpa','tin chi','diem he 4')){const g=C.gpa(p.gpa||[]);return g.gpa===null?'Bạn chưa nhập điểm hệ 4 và tín chỉ trong mục Điểm.':`GPA hiện tại theo dữ liệu đã nhập là ${g.gpa.toFixed(2)}/4, trên ${g.credits} tín chỉ. Đây không phải điểm chính thức của trường.`;}
 if(has(q,'diem','diem so','b+')){const g=s.grades;if(!g?.subjects?.length)return 'Chưa có dữ liệu điểm.';const rows=g.subjects.filter(x=>x.parts?.some(y=>y.score!==null));if(!rows.length)return 'Bạn chưa nhập điểm thành phần.';return 'Điểm thành phần đã nhập:\n'+list(rows,x=>x.name+': '+x.parts.filter(y=>y.score!==null).map(y=>y.label+' '+y.score+'/10').join(', '));}
 if(has(q,'deadline','han nop','bai tap','ky thi','lich thi','thi','qua han')){let rows=(p.deadlines||[]).filter(x=>!x.done);if(has(q,'thi','ky thi','lich thi'))rows=rows.filter(x=>x.kind==='exam');if(has(q,'qua han','tre han'))rows=rows.filter(x=>C.stamp(x)<ms);else if(explicit)rows=rows.filter(inRange);else if(has(q,'gan nhat','tiep theo','sap toi'))rows=rows.filter(x=>C.stamp(x)>=ms);rows=sorted(rows);if(!rows.length)return 'Không có deadline hoặc kỳ thi chưa hoàn thành phù hợp với câu hỏi.';if(has(q,'gan nhat','tiep theo'))return 'Mốc tiếp theo: '+deadLine(rows[0])+'.';return `Có ${rows.length} deadline/kỳ thi chưa hoàn thành${explicit?' '+scope:''}:\n`+list(rows,deadLine);}
 if(has(q,'bao gio','bao thuc','chuong','nhac nho','nhac viec','thong bao')){const jobs=C.reminderPlan(tasks,p,ms).filter(x=>x.at>=ms&&(!explicit||inRange({date:C.day(new Date(x.at))})));if(!jobs.length)return 'Không có mốc nhắc sắp tới theo cấu hình hiện tại.';return `Có ${jobs.length} mốc nhắc dự kiến${explicit?' '+scope:''}:\n`+list(jobs,x=>new Date(x.at).toLocaleString('vi-VN')+' — '+x.title+' ('+C.reminderLabel(x)+')')+'\nĐây là lịch dự kiến, không xác nhận Web Push đã gửi.';}
 if(has(q,'focus','pomodoro','tap trung')){let a=(p.sessions||[]).filter(inRange);return `Trong ${scope}, bạn đã ghi nhận ${a.length} phiên Focus hoàn thành, tổng ${dur(a.reduce((n,x)=>n+x.minutes,0))}.`;}
 if(has(q,'muc tieu','jlpt','n3','lo trinh','tien do hoc')){let a=p.goals||[];if(has(q,'jlpt','n3','tieng nhat'))a=a.filter(x=>has(norm(x.track+' '+x.title),'jlpt','n3','tieng nhat','japanese'));if(has(q,'tieng anh'))a=a.filter(x=>has(norm(x.track+' '+x.title),'tieng anh','english'));if(!a.length)return 'Chưa có mục tiêu phù hợp trong Học tập.';return `Đã hoàn thành ${a.filter(x=>x.done).length}/${a.length} mục tiêu.\n`+list(a,x=>x.title+' — '+(x.done?'Đã xong':'Chưa xong'));}
 if(has(q,'flashcard','on tap ngat quang','the on tap')){const a=(p.cards||[]).filter(x=>x.due<=date);return `Có ${a.length} thẻ đến hạn ôn tính đến ${fmt(date)}.`;}
 if(has(q,'gio trong','ranh','trong lich','hoc luc nao','nen hoc','de xuat lich')){const m=q.match(/\b(\d{1,3}) phut\b/),h=q.match(/\b(\d{1,2}) gio\b/);const minutes=m?Number(m[1]):h?Number(h[1])*60:30;if(minutes<1||minutes>180)return 'Hãy chọn phiên học từ 1 đến 180 phút, có thời gian nghỉ.';const x=C.slot(tasks,date,minutes,'08:00','21:00',date===today?ms:0);return x?`Gợi ý khung giờ trống: ${fmt(date)} lúc ${x.time}, ${dur(minutes)}. Đây chỉ là gợi ý; hãy cân nhắc ăn uống và nghỉ ngơi.`:'Không tìm được khung giờ trống phù hợp từ 08:00 đến 21:00.';}
 if(has(q,'tiep theo','ke tiep','sap toi','gan nhat')){const a=sorted(tasks.filter(x=>!x.done&&C.stamp(x)>=ms&&(!explicit||inRange(x))));return a.length?`Công việc tiếp theo: ${fmt(a[0].date)} ${taskLine(a[0])}.`:'Không có công việc sắp tới phù hợp.';}
 if(has(q,'hoan thanh','da xong','tien do','thong ke','bao nhieu gio','bao nhieu viec')){const a=C.summary(tasks,from,to);return `Trong ${scope}: hoàn thành ${a.done}/${a.total} công việc; tổng thời lượng theo lịch của việc đã hoàn thành là ${dur(a.minutes)}. Không phải thời gian học thực đo.`;}
 if(has(q,'lich','thoi khoa bieu','hom nay','ngay mai','mai','ngay kia','hom qua','tuan nay','tuan sau','tuan toi','hoc gi','mon gi','viec gi','cong viec')){const a=sorted(tasks.filter(inRange));return a.length?`Lịch ${scope} có ${a.length} công việc:\n`+list(a,taskLine):`Chưa có công việc trong lịch ${scope}.`;}
 return 'Mình có thể tra cứu lịch, deadline, báo giờ, GPA, Focus, mục tiêu và giờ trống trong TimeFlow. Hãy thử: “Ngày mai học gì?” hoặc “Deadline gần nhất là gì?”.';
}
const api={answer,norm};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TFVoice=api;
})(typeof globalThis!=='undefined'?globalThis:this);
