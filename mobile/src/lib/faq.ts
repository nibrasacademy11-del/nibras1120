import { SELLS } from './shop';

// The questions people ask most: [question, answer] in Arabic and English
const ALL: [[string, string], [string, string]][] = [
  [['هل الدراسة عن بُعد؟', 'Is the study online?'], ['نعم، بمحاضرات مباشرة ومسجلة، ولكل متدرب حساب خاص يتابع منه تقدّمه.', 'Yes, with live and recorded lectures. Every trainee has an account to follow their progress.']],
  [['كيف أسجّل في برنامج؟', 'How do I register?'], ['أضف البرنامج إلى السلة، ثم أكمل من صفحة الدفع على موقع نبراس. تُفتح لك وبياناتك مكتوبة.', 'Add the program to the cart, then finish on the payment page of the Nibras website. It opens with your details filled in.']],
  [['كيف أدفع قسطاً؟', 'How do I pay an instalment?'], ['من «مدفوعاتي» اضغط «ادفع من الموقع»، وارفع إيصال التحويل هناك.', 'In “My payments”, press “Pay on the website” and send the transfer receipt there.']],
  [['متى تصدر الشهادة؟', 'When is the certificate issued?'], ['بعد إتمام متطلبات البرنامج وسداد الرسوم كاملة.', 'After you finish the program’s requirements and pay the full fee.']],
  [['كيف أتحقق من شهادة صادرة من نبراس؟', 'How do I check a Nibras certificate?'], ['اكتب رقم الشهادة في مركز التحقق، أو امسح الرمز المطبوع عليها.', 'Write its number in the verification centre, or scan the code printed on it.']],
  [['ما الفرق بين الماجستير المهني والأكاديمي؟', 'What is the difference between a professional and an academic master?'], ['المهني يركّز على مهارات العمل بمحاور تطبيقية ومشروع عملي، والأكاديمي يركّز على البحث العلمي والرسالة.', 'The professional one is about work skills, with applied modules and a project. The academic one is about research and a thesis.']],
  [['هل تقدّمون تدريباً للشركات؟', 'Do you train companies?'], ['نعم، نصمم برامج للفرق والمؤسسات حسب احتياجها.', 'Yes, we design programs for teams and organisations around what they need.']],
];

// How to buy and pay is left out where the app does not sell
export const FAQ = SELLS ? ALL : ALL.filter(([q]) => !/register|instalment/.test(q[1]));
