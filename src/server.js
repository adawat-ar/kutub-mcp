// أدوات الموصّل
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as Q from './quran.js';

const RO = { readOnlyHint: true, openWorldHint: false };
const text = (s) => ({ content: [{ type: 'text', text: s }] });
const fail = (s) => ({ content: [{ type: 'text', text: s }], isError: true });
const SRC = 'المصدر: نص المصحف العثماني (رواية حفص) من QuranEnc.com، المطابق لمصحف مجمع الملك فهد لطباعة المصحف الشريف.';
const fmt = (x) => `﴿${x.text}﴾ [${x.surahName}: ${x.ayah}]`;

export function createServer() {
  const server = new McpServer(
    { name: 'kutub-mcp', title: 'المكتبة الإسلامية', version: '0.1.0' },
    {
      instructions:
        'موصّل المكتبة الإسلامية. يحتوي حاليًا: المصحف الشريف كاملًا (رواية حفص، 6236 آية). ' +
        'قواعد ملزمة: (1) أي آية تذكرها يجب أن تأتي من أدوات هذا الموصّل، ولا تكتب آية من الذاكرة أبدًا. ' +
        '(2) انقل نص الآية حرفيًا كما ورد بين ﴿ ﴾ مع اسم السورة ورقم الآية، دون أي تعديل أو اختصار. ' +
        '(3) أجب من النصوص المسترجعة فقط، وإن لم تجد ما يجيب فقل ذلك صراحة. ' +
        '(4) لا تفسّر الآيات من عندك ولا تُصدر فتاوى؛ التفسير سيضاف من كتب التفسير المعتمدة. ' +
        'ALWAYS fetch Quran verses with these tools; never quote the Quran from memory.',
    }
  );

  server.registerTool(
    'search_quran',
    {
      title: 'البحث في المصحف',
      description:
        'يبحث في نص المصحف بكلمة أو جزء من آية، ويتسامح مع التشكيل والهمزات والأخطاء الإملائية البسيطة. يرجع الآيات بالرسم العثماني مع السورة ورقم الآية. ' +
        'استخدمها دائمًا قبل ذكر أي آية. Search the Quran text; always use before quoting any verse.',
      inputSchema: {
        query: z.string().min(2).max(200).describe('كلمات من الآية، مثل: الله لا إله إلا هو الحي القيوم'),
        surah: z.union([z.number().int().min(1).max(114), z.string()]).optional().describe('حصر البحث في سورة (رقمها أو اسمها)'),
        limit: z.number().int().min(1).max(50).default(10),
      },
      annotations: RO,
    },
    async ({ query, surah, limit }) => {
      const r = Q.searchQuran(query, { limit, surah });
      if (!r.total) return text(`لم أجد «${query}» في المصحف. تأكد من الكلمات، ولا تنسب للقرآن نصًا لم يُعثر عليه.`);
      const head = (r.correctedQuery ? `(لوحة المفاتيح كانت إنجليزية؛ تم البحث عن «${r.correctedQuery}»)\n` : '') + `عدد المواضع: ${r.total}${r.total > r.items.length ? ` (يُعرض أول ${r.items.length})` : ''}`;
      return text(`${head}\n\n${r.items.map(fmt).join('\n\n')}\n\n---\n${SRC}`);
    }
  );

  server.registerTool(
    'get_ayat',
    {
      title: 'عرض آيات',
      description: 'يعرض آية أو مجموعة آيات من سورة (حتى 50 آية) بالرسم العثماني. السورة برقمها أو اسمها، مثل: البقرة 255، أو الكهف من 1 إلى 10.',
      inputSchema: {
        surah: z.union([z.number().int().min(1).max(114), z.string()]).describe('رقم السورة أو اسمها'),
        from: z.number().int().min(1).default(1).describe('رقم الآية الأولى'),
        to: z.number().int().min(1).optional().describe('رقم الآية الأخيرة (اختياري)'),
      },
      annotations: RO,
    },
    async ({ surah, from, to }) => {
      try {
        const r = Q.getAyat(surah, from, to);
        return text(`سورة ${r.surahName} (عدد آياتها ${r.count})\n\n${r.ayat.map(fmt).join('\n\n')}\n\n---\n${SRC}`);
      } catch (e) {
        return fail(e.message);
      }
    }
  );

  server.registerTool(
    'list_surahs',
    {
      title: 'فهرس السور',
      description: 'يعرض أسماء سور القرآن الـ114 مع أرقامها وعدد آيات كل سورة.',
      inputSchema: {},
      annotations: RO,
    },
    async () => text(Q.surahs.map((s) => `${s.n}. ${s.name} — ${s.ayat.length} آية`).join('\n') + `\n\nالمجموع: ${Q.TOTAL_AYAT} آية`)
  );

  return server;
}
