/* Structured, opt-in local preferences. No raw transcripts, no cloud calls. */
(function(root){'use strict';
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase().trim().replace(/\s+/g,' ');
const periods={any:'Linh hoạt',morning:'Buổi sáng',afternoon:'Buổi chiều',evening:'Buổi tối'};
const topics={schedule:'Lịch học',deadline:'Deadline',focus:'Focus',free:'Giờ trống',alarm:'Nhắc việc',goal:'Mục tiêu',card:'Flashcard',progress:'Tiến độ',grades:'Điểm',gpa:'GPA'};
function describe(raw,C){const m=C.memoryConfig(raw);return `Phiên học: ${m.minutes?m.minutes+' phút':'Chưa đặt (mặc định 30 phút)'}\nKhung giờ: ${periods[m.period]}\nMôn ưu tiên khi hạn bằng nhau: ${m.subject||'Chưa đặt'}\nNhớ chủ đề qua lần mở app: ${m.keepTopic?(topics[m.topic]||'Đã bật, chưa có chủ đề'):'Tắt'}`;}
function respond(raw,s,C){const original=String(raw??'').trim().replace(/[?!.,]+$/,'').replace(/\s+/g,' '),q=norm(original),m=C.memoryConfig(s.premium?.memory);if(/^(?:ban |ai |timeflow )?(?:dang )?nho gi(?: ve minh| ve toi)?$/.test(q)||/^(?:xem|doc) bo nho(?: ai)?$/.test(q))return {text:'Bộ nhớ cục bộ hiện tại:\n'+describe(m,C)};
 if(/^(?:minh |toi )?(?:thich hoc luc nao|thich hoc buoi nao|moi phien hoc bao lau|mon uu tien la gi)$/.test(q))return {text:describe(m,C)};
 let match,patch,summary;if((match=q.match(/^nho (?:rang )?(?:minh |toi )?(?:thich )?(?:moi )?phien hoc (\d{1,3}) phut$/))){const n=+match[1];if(n<15||n>60)return {text:'Chọn thời lượng từ 15 đến 60 phút.'};patch={minutes:n};summary=`Ghi nhớ mỗi phiên học ${n} phút`;}
 else if((match=q.match(/^nho (?:rang )?(?:minh |toi )?thich hoc (?:buoi )?(sang|chieu|toi)$/))){patch={period:{sang:'morning',chieu:'afternoon',toi:'evening'}[match[1]]};summary='Ghi nhớ khung giờ: '+periods[patch.period];}
 else if((match=q.match(/^nho (?:rang )?(?:minh |toi )?mon uu tien (?:la )?(.+)$/))){const subject=original.split(/\s+/).slice(-match[1].split(' ').length).join(' ');if(!subject||subject.length>80)return {text:'Tên môn cần từ 1–80 ký tự.'};patch={subject};summary='Ghi nhớ môn ưu tiên khi hạn bằng nhau: '+subject;}
 else if(/^nho chu de (?:hoi )?(?:gan nhat|qua lan mo app)$/.test(q)){patch={keepTopic:true};summary='Bật lưu chủ đề gần nhất (không lưu câu hỏi hoặc ngày cũ)';}
 else if(/^(?:quen|xoa) (?:het |toan bo )?bo nho(?: ai)?$/.test(q)){patch={minutes:null,period:'any',subject:'',keepTopic:false,topic:null};summary='Xóa bộ nhớ sở thích và chủ đề; giữ nguyên lịch học';}
 else if(/^nho\b/.test(q))return {text:'Mình chỉ lưu sở thích học tập có cấu trúc. Ví dụ: “Nhớ mỗi phiên học 45 phút”, “Nhớ mình thích học buổi tối”, “Nhớ môn ưu tiên là Python”. Không nhập mật khẩu hoặc thông tin nhạy cảm.'};else return null;
 return {plan:{kind:'memory',patch,summary,warnings:[],before:JSON.stringify(m)}};
}
function apply(plan,s,C){if(plan.kind!=='memory'||plan.before!==JSON.stringify(C.memoryConfig(s.premium?.memory)))throw Error('Bộ nhớ đã thay đổi. Hãy hỏi lại.');return {...s,premium:{...s.premium,memory:C.memoryConfig({...s.premium?.memory,...plan.patch})}};}
const api={respond,apply,describe};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.TFMemory=api;
})(globalThis);
