// أدوات الموصّل
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import * as Q from './quran.js';
import * as T from './tafsir.js';

const RO = { readOnlyHint: true, openWorldHint: false };
const text = (s) => ({ content: [{ type: 'text', text: s }] });
const fail = (s) => ({ content: [{ type: 'text', text: s }], isError: true });
const SRC = 'المصدر: نص المصحف العثماني (رواية حفص) من QuranEnc.com، المطابق لمصحف مجمع الملك فهد لطباعة المصحف الشريف.';
const fmt = (x) => `﴿${x.text}﴾ [${x.surahName}: ${x.ayah}]`;

export function createServer() {
  const server = new McpServer(
    { name: 'kutub-mcp', title: 'المكتبة الإسلامية', version: '0.2.1' },
    {
      instructions:
        'موصّل المكتبة الإسلامية. يحتوي حاليًا: المصحف الشريف كاملًا (رواية حفص، 6236 آية)، والتفاسير: التفسير الميسّر (مجمع الملك فهد)، والمختصر في التفسير (مركز تفسير)، وتفسير السعدي. ' +
        'قواعد ملزمة: (1) أي آية تذكرها يجب أن تأتي من أدوات هذا الموصّل، ولا تكتب آية من الذاكرة أبدًا. ' +
        '(2) انقل نص الآية حرفيًا كما ورد بين ﴿ ﴾ مع اسم السورة ورقم الآية، دون أي تعديل أو اختصار. ' +
        '(3) أجب من النصوص المسترجعة فقط، وإن لم تجد ما يجيب فقل ذلك صراحة. ' +
        '(4) لا تفسّر الآيات من عندك أبدًا؛ عند السؤال عن معنى آية استخدم get_tafsir وانقل كلام المفسر منسوبًا إليه باسمه، ولا تخلط قوله بكلامك. لا تُصدر فتاوى. ' +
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

  const BOOK_ENUM = z.enum(['moyassar', 'mokhtasar', 'saadi']);
  const SRC_T = (ids) => 'المصدر: ' + ids.map((id) => { const b = T.bookInfo(id); return `${b.title} — ${b.by} (الإصدار ${b.version}، ${b.source})`; }).join('؛ ') + '. النص منقول كما هو دون تعديل.';

  server.registerTool(
    'get_tafsir',
    {
      title: 'تفسير آية',
      description:
        'يعرض تفسير آية أو حتى 10 آيات من كتب التفسير المعتمدة: moyassar = التفسير الميسّر (مجمع الملك فهد)، mokhtasar = المختصر في التفسير (مركز تفسير)، saadi = تفسير السعدي. ' +
        'الافتراضي: الميسّر والسعدي. استخدمها لأي سؤال عن معنى آية بدل التفسير من الذاكرة.',
      inputSchema: {
        surah: z.union([z.number().int().min(1).max(114), z.string()]).describe('رقم السورة أو اسمها'),
        from: z.number().int().min(1).describe('رقم الآية'),
        to: z.number().int().min(1).optional().describe('آخر آية (اختياري، حتى 10 آيات)'),
        books: z.array(BOOK_ENUM).min(1).max(3).default(['moyassar', 'saadi']).describe('كتب التفسير المطلوبة'),
      },
      annotations: RO,
    },
    async ({ surah, from, to, books }) => {
      try {
        const r = T.getTafsir(surah, from, to, books);
        const out = [`سورة ${r.surahName}`];
        for (const a of r.ayat) {
          out.push('', `﴿${a.text}﴾ [${r.surahName}: ${a.ayah}]`);
          for (const t of a.tafasir) out.push('', `**${t.title}:**`, t.text || '(لم يرد في هذا الكتاب تفسير مستقل لهذه الآية)');
          out.push('', '───');
        }
        out.push(SRC_T(books));
        return text(out.join('\n'));
      } catch (e) {
        return fail(e.message);
      }
    }
  );

  server.registerTool(
    'search_tafsir',
    {
      title: 'البحث في التفاسير',
      description: 'يبحث في نصوص التفاسير (الميسّر، المختصر، السعدي) عن موضوع أو كلمة، مثل: الربا، بر الوالدين، الصبر. يرجع الآيات التي تناولها المفسرون مع كلامهم.',
      inputSchema: {
        query: z.string().min(2).max(200).describe('الموضوع أو الكلمات'),
        book: BOOK_ENUM.optional().describe('حصر البحث في كتاب واحد'),
        limit: z.number().int().min(1).max(20).default(8),
      },
      annotations: RO,
    },
    async ({ query, book, limit }) => {
      const r = T.searchTafsir(query, { book, limit });
      if (!r.total) return text(`لم أجد «${query}» في التفاسير المتاحة.`);
      const out = [`عدد النتائج: ${r.total}${r.total > r.items.length ? ` (يُعرض أول ${r.items.length})` : ''}`];
      for (const x of r.items) out.push('', `**${x.title}** — [${x.surahName}: ${x.ayah}${x.to ? '–' + x.to : ''}]`, x.text);
      out.push('', SRC_T(book ? [book] : ['moyassar', 'mokhtasar', 'saadi']));
      return text(out.join('\n'));
    }
  );

  return server;
}
