// The words that are not accepted in the groups' conversations, and ordinary ones that look like them
const test = require('node:test');
const assert = require('node:assert/strict');
const { hasBadWords } = require('../lib/wordFilter');

test('insults are caught however they are written', () => {
    for (const x of ['يا شرموطة', 'والشرموط', 'شـرمـوط', 'شَرْمُوط', 'شررررموط', 'ك س م ك', 'ك.س.م.ك', 'يا كلب', 'يا  كلب!', 'ابن الكلب', 'يا خول', 'FUCK you', 'fuuuuck', 'f u c k', 'sh1t', '$hit', 'what an asshole', 'motherfucker', 'كس أمك'])
        assert.equal(hasBadWords(x), true, x);
});
test('ordinary words are not', () => {
    for (const x of ['', null, 'السلام عليكم ورحمة الله', 'خوّل المدير الموظف بالتوقيع', 'تم تخويل الموظف', 'بكس التجميع', 'الفاكس لا يعمل', 'فكس', 'عكس الاتجاه', 'مكسب', 'كسر الرقم', 'نيك نيم', 'العلاقة بين الجنسين في بيئة العمل', 'النوع والجنس', 'زبدة الكلام', 'محاضرة عن كلب الحراسة', 'القواد والمديرون', 'عصير', 'كسب العميل', 'assessment class', 'Scunthorpe', 'Dick Smith', 'shift 5', 'I passed the assignment', 'a b c', 'أ ب ج', 'هل و م ن', 'بيكسل', 'متناسق', 'منيحة', 'لبوابة الدخول', 'طيران', 'عرصات البناء', 'sussex', 'التكسير', 'اكسسوار', 'كسوة'])
        assert.equal(hasBadWords(x), false, x);
});
