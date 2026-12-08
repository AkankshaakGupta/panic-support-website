/**
 * Latest panic/anxiety research articles for the Learn library.
 *
 * Live from the Europe PMC REST API (free, no key, CORS-enabled):
 *   https://www.ebi.ac.uk/europepmc/webservices/rest/search
 * Query targets panic/anxiety-disorder literature in PubMed (SRC:MED),
 * sorted by publication date. Summaries are short excerpts derived
 * faithfully from each article's abstract and labelled as such; if an
 * abstract is missing we say so instead of inventing a summary.
 * Results are cached in localStorage for 12 hours. On error/offline the
 * section shows a calm fallback and the curated library below still works.
 */
import { useEffect, useState } from 'react';
import { Card, GhostButton } from './ui';

const CACHE_KEY = 'psw_latest_articles_v1';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const QUERY =
  '(TITLE:"panic disorder" OR TITLE:"panic attack" OR TITLE:"anxiety disorder" OR TITLE:"anxiety disorders" OR TITLE_ABS:"panic disorder") AND SRC:MED';

interface Article {
  id: string;
  title: string;
  authors: string;
  journal: string;
  date: string;
  summary: string | null;
  url: string;
  isPreprint: boolean;
}

interface EuropePmcResult {
  id?: string;
  source?: string;
  title?: string;
  authorString?: string;
  journalInfo?: { journal?: { title?: string } };
  firstPublicationDate?: string;
  pubYear?: string;
  abstractText?: string;
  doi?: string;
  pmid?: string;
  pubTypeList?: { pubType?: string[] };
}

function stripHtml(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Short summary from the abstract: first sentences, capped in length. */
function summariseAbstract(abstract: string | undefined): string | null {
  if (!abstract) return null;
  const clean = stripHtml(abstract);
  if (!clean) return null;
  const sentences = clean.match(/[^.!?]+[.!?]+/g) ?? [clean];
  let summary = '';
  for (const sentence of sentences) {
    if (summary && summary.length + sentence.length > 420) break;
    summary += sentence;
    if (summary.length >= 240) break;
  }
  summary = summary.trim();
  if (summary.length > 460) summary = `${summary.slice(0, 457).trimEnd()}…`;
  return summary || null;
}

function toArticle(r: EuropePmcResult): Article | null {
  if (!r.title) return null;
  const url = r.doi
    ? `https://doi.org/${r.doi}`
    : r.pmid
      ? `https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/`
      : r.id && r.source
        ? `https://europepmc.org/article/${r.source}/${r.id}`
        : null;
  if (!url) return null;
  const pubTypes = (r.pubTypeList?.pubType ?? []).join(' ').toLowerCase();
  return {
    id: `${r.source ?? ''}:${r.id ?? r.doi ?? r.title}`,
    title: stripHtml(r.title),
    authors: r.authorString ?? '',
    journal: r.journalInfo?.journal?.title ?? '',
    date: r.firstPublicationDate ?? r.pubYear ?? '',
    summary: summariseAbstract(r.abstractText),
    url,
    isPreprint: r.source === 'PPR' || pubTypes.includes('preprint'),
  };
}

function readCache(): Article[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; articles: Article[] };
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
    return Array.isArray(parsed.articles) ? parsed.articles : null;
  } catch {
    return null;
  }
}

export default function LatestArticles() {
  const [articles, setArticles] = useState<Article[] | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = async (force = false) => {
    if (!force) {
      const cached = readCache();
      if (cached) {
        setArticles(cached);
        setStatus('ready');
        return;
      }
    }
    setStatus('loading');
    try {
      const params = new URLSearchParams({
        query: QUERY,
        format: 'json',
        resultType: 'core',
        pageSize: '10',
        sort: 'P_PDATE_D desc',
      });
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15000);
      const res = await fetch(
        `https://www.ebi.ac.uk/europepmc/webservices/rest/search?${params.toString()}`,
        { signal: controller.signal },
      );
      window.clearTimeout(timeout);
      if (!res.ok) throw new Error(`Europe PMC ${res.status}`);
      const data = (await res.json()) as {
        resultList?: { result?: EuropePmcResult[] };
      };
      const results = (data.resultList?.result ?? [])
        .map(toArticle)
        .filter((a): a is Article => a !== null)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5);
      setArticles(results);
      setStatus('ready');
      try {
        localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({ savedAt: Date.now(), articles: results }),
        );
      } catch {
        /* cache is best-effort */
      }
    } catch {
      // Offline or API unavailable: keep any cached copy, else calm error.
      const cached = readCache();
      if (cached) {
        setArticles(cached);
        setStatus('ready');
      } else {
        setStatus('error');
      }
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mb-10">
      <p className="mb-4 text-sm leading-relaxed text-mist-500">
        Latest panic and anxiety research from Europe PMC / PubMed, with a short
        summary from each article&apos;s abstract. Research summaries only — not
        personal medical advice.
      </p>

      {status === 'loading' && (
        <Card>
          <p className="text-sm text-mist-500" role="status">
            Loading latest articles…
          </p>
        </Card>
      )}

      {status === 'error' && (
        <Card>
          <p className="mb-3 text-sm leading-relaxed text-mist-300" role="alert">
            Latest articles could not be loaded right now (you may be offline).
            The curated library below still works.
          </p>
          <GhostButton onClick={() => void load(true)}>Try again</GhostButton>
        </Card>
      )}

      {status === 'ready' && articles !== null && articles.length === 0 && (
        <Card>
          <p className="text-sm text-mist-500">
            No recent articles found right now. The curated library below still
            works.
          </p>
        </Card>
      )}

      {status === 'ready' && articles !== null && articles.length > 0 && (
        <>
          <div className="space-y-3">
            {articles.map((a) => (
              <Card key={a.id}>
                <h3 className="font-semibold leading-snug text-mist-100">{a.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-mist-600">
                  {[a.date, a.journal, a.isPreprint ? 'Preprint — not yet peer reviewed' : '']
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {a.authors && (
                  <p className="mt-0.5 line-clamp-1 text-xs text-mist-600">{a.authors}</p>
                )}
                <p className="mt-2 text-sm leading-relaxed text-mist-300">
                  {a.summary ? (
                    <>
                      <span className="font-medium text-mist-100">Summary: </span>
                      {a.summary}
                    </>
                  ) : (
                    'Abstract unavailable — open the article to read it at the source.'
                  )}
                </p>
                <a
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-glow-300 underline decoration-glow-300/40 underline-offset-2 hover:decoration-glow-300"
                  aria-label={`Read original article: ${a.title}`}
                >
                  Read original article ↗
                </a>
              </Card>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void load(true)}
            className="mt-3 inline-flex min-h-11 items-center rounded-2xl border border-glow-400/30 bg-glow-500/10 px-4 text-sm font-medium text-glow-300 hover:bg-glow-500/20"
          >
            Refresh articles
          </button>
        </>
      )}
    </div>
  );
}
