// The website's first articles (5 Dec 2026). The home page used to carry "Why Nibras?", "Your
// journey in 4 steps" and the questions and answers; they moved here as articles, with one on the
// professional and the academic master's.
//
// Each one is added once: the key is remembered in SiteSettings.starterArticles, so an article the
// owner edits keeps the edits and one they delete does not come back. An article that already has
// the same link name is left alone.

const Article = require('../models/Article');
const SiteSettings = require('../models/SiteSettings');

const ARTICLES = [
    {
        key: 'master-difference',
        slug: 'professional-vs-academic-master',
        featured: true,
        titleAr: 'الفرق بين الماجستير المهني والماجستير الأكاديمي: أيهما يناسبك؟',
        titleEn: "Professional or academic master's: which one is right for you?",
        excerptAr: 'كلاهما ماجستير، لكن كل واحد منهما مصمم لهدف مختلف. مقارنة واضحة في الهدف وطريقة الدراسة ومشروع التخرج ومن يناسبه كل منهما.',
        excerptEn: "Both are master's degrees, built for different goals. A clear comparison of the goal, the way you study, the final work and who each one suits.",
        bodyAr: `كثير من المتدربين يسألوننا السؤال نفسه قبل التسجيل: هل أدرس ماجستيراً مهنياً أم أكاديمياً؟ الاثنان درجة ماجستير، لكن كل واحد منهما مصمم لهدف مختلف، والاختيار الصحيح يبدأ من سؤال واحد: ماذا تريد أن تفعل بعد التخرج؟

## الماجستير المهني

الماجستير المهني موجّه لمن يعمل بالفعل ويريد أن يطوّر مهاراته في مجاله ويتقدم وظيفياً. يدرس المتدرب محاور تطبيقية مرتبطة بسوق العمل، ويتعامل مع دراسات حالة من مواقف حقيقية، وينتهي البرنامج بمشروع عملي يعالج مشكلة واقعية في مجال عمله.

- الهدف: تطوير المهارات العملية والترقي الوظيفي
- طريقة الدراسة: محاور تطبيقية ودراسات حالة
- مشروع التخرج: مشروع عملي على مشكلة حقيقية
- يناسب: الموظفين وأصحاب الخبرة الذين يريدون نقلة في عملهم
- مع العمل: مصمم ليتماشى مع ارتباطات العمل

## الماجستير الأكاديمي

الماجستير الأكاديمي موجّه لمن يريد أن يتعمق في البحث العلمي. يدرس المتدرب مقررات نظرية ومناهج البحث، ثم يكتب رسالة بحثية يناقشها أمام لجنة، وهو عادة الطريق الطبيعي لمن يخطط للدكتوراه أو للتدريس الجامعي.

- الهدف: البحث العلمي والتمهيد للدكتوراه
- طريقة الدراسة: مقررات نظرية ومناهج بحث
- مشروع التخرج: رسالة بحثية تُناقش
- يناسب: من يريد أن يكمل في البحث أو التدريس الجامعي
- مع العمل: يحتاج غالباً إلى تفرغ أكبر

## كيف تختار؟

- إذا كان هدفك ترقية أو نقلة في عملك الحالي، أو تغيير مسارك إلى مجال قريب، فالماجستير المهني هو الأقرب لك.
- إذا كان هدفك الدكتوراه أو التدريس في الجامعة أو العمل في البحث، فالماجستير الأكاديمي هو الأنسب.
- إذا كان وقتك محدوداً بسبب العمل، فانتبه إلى أن البرامج المهنية مصممة عادة لتناسب من يعمل.

## قبل أن تسجل

الاعتراف بأي شهادة يختلف حسب الجهة المانحة والدولة التي ستستخدم فيها الشهادة. اسأل دائماً عن الجهة المانحة واعتماد البرنامج قبل التسجيل، وتأكد أنه يناسب الغرض الذي تريده منه.

لست متأكداً أيهما يناسبك؟ تواصل معنا على واتساب، وسيساعدك مستشار تعليمي على الاختيار حسب خبرتك وهدفك.`,
        bodyEn: `Many learners ask us the same question before they enrol: should I study a professional or an academic master's? Both are master's degrees, but each is built for a different goal, and the right choice starts with one question: what do you want to do after you graduate?

## The professional master's

A professional master's is for people who already work and want to grow their skills and advance in their field. You study applied modules tied to the job market, work through case studies from real situations, and finish with a practical project that tackles a real problem in your field.

- The goal: practical skills and career advancement
- How you study: applied modules and case studies
- The final work: a practical project on a real problem
- Who it suits: working people and experienced professionals who want a step up
- With a job: designed to fit around work

## The academic master's

An academic master's is for people who want to go deep into research. You study theory and research methods, then write a research thesis and defend it before a committee. It is usually the natural path to a PhD or to university teaching.

- The goal: scientific research and a path to a PhD
- How you study: theory courses and research methods
- The final work: a research thesis with a defense
- Who it suits: those heading to research or university teaching
- With a job: usually needs more time

## How to choose

- If your goal is a promotion or a step up in your current work, or a move into a nearby field, the professional master's is the closer fit.
- If your goal is a PhD, university teaching or research work, the academic master's fits better.
- If work leaves you little time, note that professional programs are usually designed for people who work.

## Before you enrol

How a degree is recognized depends on the awarding body and on the country where you will use it. Always ask about the awarding body and the program's accreditation before you enrol, and make sure it fits the purpose you want it for.

Not sure which one suits you? Message us on WhatsApp and an education advisor will help you choose based on your experience and your goal.`
    },
    {
        key: 'why-nibras',
        slug: 'why-nibras',
        titleAr: 'لماذا نبراس؟ لأن طموحك المهني يستحق أكثر من مجرد شهادة',
        titleEn: 'Why Nibras? Because your ambition deserves more than a certificate',
        excerptAr: 'صممنا تجربة نبراس لتساعدك على التعلم والتطور بطريقة تناسب أهدافك المهنية واحتياجاتك. ستة أسباب تجعل نبراس اختياراً مختلفاً.',
        excerptEn: 'We designed the Nibras experience to help you learn and grow in a way that fits your goals. Six reasons Nibras is a different choice.',
        bodyAr: `صممنا تجربة نبراس لتساعدك على التعلم والتطور بطريقة تتناسب مع أهدافك المهنية واحتياجاتك.

## برامج ومسارات متنوعة

من الدورات التدريبية إلى الدبلومات والبرامج المهنية المتقدمة، خيارات تناسب مراحل مختلفة من رحلتك المهنية.

## تخصصات مهنية متعددة

مجموعة من المجالات الإدارية والتقنية والمهنية التي تواكب احتياجات بيئة العمل الحديثة وتحدياتها.

## تعلم مرن

طوّر نفسك واكتسب المعرفة بطريقة تتناسب مع عملك والتزاماتك اليومية عبر بيئة تعليمية ذكية وميسرة.

## محتوى متخصص

معرفة ومهارات مرتبطة بالتخصص مباشرة، مع التركيز على الجانب العملي والاستفادة المهنية الواقعية.

## تجربة تعليمية متكاملة

رحلة منظمة تبدأ باختيار البرنامج المناسب وتستمر خلال التعلم والتفاعل والمتابعة والتقييم المستمر.

## توجه نحو المستقبل

نواكب التحولات المتسارعة في قطاعات الأعمال والتقنية والمهارات، لنساعدك على الاستعداد لما هو قادم بثقة.`,
        bodyEn: `We designed the Nibras learning experience to support your career goals with flexibility and real value.

## Diverse programs and pathways

From focused short courses to professional diplomas and advanced programs, there are options for every stage of your career.

## Many professional fields

Management, technical and professional fields that keep up with the needs and challenges of today's workplace.

## Flexible learning

Learn on your schedule, around your work and your daily commitments, in a smart and easy learning environment.

## Specialized content

Knowledge and skills tied directly to your field, with a focus on practical, real-world use.

## A complete learning experience

A structured journey from choosing the right program through learning, interaction, follow-up and continuous assessment.

## Ready for the future

We keep pace with fast changes in business, technology and skills, to help you prepare for what comes next with confidence.`
    },
    {
        key: 'journey',
        slug: 'your-journey-with-nibras',
        titleAr: 'رحلتك مع نبراس تبدأ في 4 خطوات',
        titleEn: 'Your journey with Nibras in 4 steps',
        excerptAr: 'خطوات بسيطة وواضحة ترسم لك مسار التعلم من البداية حتى تحقيق الأثر المهني الذي تريده: اكتشف، اختر، تعلّم، تطوّر.',
        excerptEn: 'Four simple, clear steps from finding a program to real professional impact: discover, choose, learn, advance.',
        bodyAr: `خطوات بسيطة وواضحة ترسم لك مسار التعلم من البداية وحتى تحقيق الأثر المهني المنشود.

## 1. اكتشف

استكشف البرامج والتخصصات وحدد المجال الأقرب إلى أهدافك ومسارك المهني. في صفحة كل برنامج تجد محاوره وعدد ساعات كل محور ومواعيد المجموعات القادمة.

## 2. اختر

اختر البرنامج والمستوى التعليمي الذي يتناسب مع احتياجاتك وطموحك، ثم أضفه إلى السلة وأرسل طلب التسجيل، أو تواصل معنا على واتساب ليساعدك مستشار تعليمي.

## 3. تعلّم

ابدأ رحلتك التعليمية واستفد من المحتوى والتجربة والمدربين المتخصصين، بمحاضرات مباشرة ومسجلة تتابعها من حسابك الخاص.

## 4. تطوّر

حوّل ما تعلمته إلى قيمة مهنية ملموسة، واحصل على شهادتك برقم تحقق إلكتروني، وواصل بناء مستقبلك بثقة.`,
        bodyEn: `A clear roadmap from finding a program to real professional impact.

## 1. Discover

Explore programs and specialties to find the track closest to your professional goals. Each program page lists its modules, the hours of each module and the dates of the next groups.

## 2. Choose

Choose the program and level that match your experience, schedule and ambitions, then add it to your cart and send the enrollment request, or message us on WhatsApp and an advisor will help you.

## 3. Learn

Start learning with expert trainers and practical content, through live and recorded lectures you follow from your own account.

## 4. Advance

Turn what you learned into real value at work, receive your certificate with an online verification number, and keep building your future with confidence.`
    },
    {
        key: 'faq',
        slug: 'nibras-faq',
        titleAr: 'أكثر ما يسألنا عنه المتدربون',
        titleEn: 'What people ask us most',
        excerptAr: 'إجابات مختصرة عن الدراسة عن بُعد، والتسجيل، والتحقق من الشهادات، وموعد إصدارها، وتدريب الشركات.',
        excerptEn: 'Short answers about studying online, enrolling, verifying certificates, when they are issued and corporate training.',
        bodyAr: `## ما هي أكاديمية نبراس؟

أكاديمية نبراس للتدريب والتأهيل المهني تقدم دورات مهنية ودبلومات وماجستير ودكتوراه مهنية، إلى جانب حلول تدريب للشركات.

## هل الدراسة عن بُعد؟

نعم، الدراسة عن بُعد بمحاضرات مباشرة ومسجلة، ولكل متدرب حساب خاص يتابع منه تقدمه ومحاضراته.

## ما الفرق بين الماجستير المهني والأكاديمي؟

الماجستير المهني يركز على تطوير مهاراتك في العمل بمحاور تطبيقية ومشروع عملي، أما الأكاديمي فيركز على البحث العلمي والرسالة ويمهد للدكتوراه. اقرأ المقارنة الكاملة في مقال "الفرق بين الماجستير المهني والماجستير الأكاديمي".

## كيف أتحقق من شهادة صادرة من نبراس؟

لكل شهادة رقم تحقق إلكتروني، اكتبه في صفحة التحقق من الشهادات على الموقع لتظهر بيانات الشهادة وحالتها.

## متى تصدر الشهادة؟

تصدر الشهادة بعد إتمام متطلبات البرنامج وسداد الرسوم كاملة، وتصل للمتدرب نسخة رقمية.

## كيف أسجل في برنامج؟

اختر البرنامج من صفحة البرامج وأضفه إلى السلة ثم أرسل طلب التسجيل، أو تواصل معنا على واتساب وسيساعدك مستشار تعليمي.

## هل تقدمون تدريباً للشركات؟

نعم، نصمم برامج تدريب للفرق والمؤسسات حسب احتياجها، وتجد التفاصيل في صفحة حلول الشركات.`,
        bodyEn: `## What is Nibras Academy?

Nibras Academy for Training & Professional Qualification offers professional courses, diplomas, professional master's and doctorates, and training solutions for companies.

## Is the study online?

Yes. You study remotely with live and recorded lectures, and every learner has a personal account to follow their progress and lectures.

## What is the difference between a professional and an academic master's?

A professional master's builds your skills at work through applied modules and a practical project; an academic master's focuses on research and a thesis and leads towards a PhD. Read the full comparison in the article "Professional or academic master's: which one is right for you?".

## How do I verify a Nibras certificate?

Every certificate has a verification number. Enter it on the certificate verification page of the website to see the certificate and its status.

## When is the certificate issued?

Once the program's requirements are met and the fees are paid in full; the learner receives a digital copy.

## How do I enroll in a program?

Choose the program on the programs page, add it to your cart and send the enrollment request, or message us on WhatsApp and an advisor will help you.

## Do you train companies?

Yes. We design training programs for teams and organizations around their needs; see the corporate solutions page.`
    }
];

// one run at a time in this process (the start-up and a test may both call it)
let running = null;
function plant() {
    if (!running) running = plantNow().finally(() => { running = null; });
    return running;
}

async function plantNow() {
    const settings = (await SiteSettings.findOne()) || await SiteSettings.create({});
    const done = new Set(settings.starterArticles || []);
    const before = done.size;
    const now = Date.now();
    let added = 0;
    for (const [i, a] of ARTICLES.entries()) {
        if (done.has(a.key)) continue;
        const { key, ...fields } = a;
        if (!(await Article.exists({ slug: a.slug }))) {
            try {
                // a minute apart, in this order, so the newest-first list keeps it
                await Article.create({ ...fields, status: 'published', publishedAt: new Date(now - i * 60000) });
                added += 1;
            } catch (err) {
                if (err.code !== 11000) throw err;
            }
        }
        done.add(key);
    }
    if (done.size !== before) await SiteSettings.updateOne({ _id: settings._id }, { $addToSet: { starterArticles: { $each: [...done] } } });
    if (added) console.log(`Starter articles added: ${added}`);
    return added;
}

module.exports = { ARTICLES, plant };
