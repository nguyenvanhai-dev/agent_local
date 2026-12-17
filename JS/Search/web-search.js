const LANGUAGE_HOSTS = Object.freeze({ vi: "vi", ru: "ru", en: "en", zh: "zh" });
const ENGLISH_SEARCH_FILLER = /\b(?:please|tell me|explain|what is|what are|how is|how are|how does|about|search|the internet|connect to the internet|from wikipedia|on wikipedia|wikipedia)\b/giu;
const VIETNAMESE_SEARCH_FILLER = /(?<![\p{L}\p{N}])(?:hãy|cho tôi biết|giải thích|tìm kiếm|kết nối internet|trên internet|từ wikipedia|lọc từ wikipedia|trên wikipedia|wikipedia|là gì|như thế nào|ra sao|giúp tôi)(?![\p{L}\p{N}])/giu;
const SEARCH_STOP_WORDS = new Set(
  (
    "a an and are as at be by can do does for from in is it of on or that the this to was were what when where which who with you your " +
    "các cái của được hay khi không là mà một này những ở và về với trong tôi bạn hãy cho biết giải thích tìm kiếm kết nối internet trên từ như thế nào ra sao giúp lọc " +
    "и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под подо будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда сегодня можно при наконец два об этом каждый другой"
  ).split(/\s+/).map(comparableText)
);

function comparableText(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

function extractQueryTerms(query) {
  const cleaned = String(query ?? "")
    .normalize("NFC")
    .replace(ENGLISH_SEARCH_FILLER, " ")
    .replace(VIETNAMESE_SEARCH_FILLER, " ");
  const normalized = comparableText(cleaned);
  const rawTokens = normalized.match(/\p{Script=Han}+|[\p{L}\p{N}]+/gu) ?? [];
  const terms = new Set();
  for (const token of rawTokens) {
    if (SEARCH_STOP_WORDS.has(token)) continue;
    if (/\p{Script=Han}/u.test(token)) {
      if (token.length < 2) continue;
      for (let index = 0; index < token.length - 1; index += 1) {
        terms.add(token.slice(index, index + 2));
      }
    } else if (token.length > 1 && !SEARCH_STOP_WORDS.has(token)) {
      terms.add(token);
    }
  }
  return [...terms];
}

function rankRelevantResults(pages, query) {
  const terms = extractQueryTerms(query);
  if (!terms.length) return [];
  return pages.map((page, index) => {
    const title = comparableText(page.title);
    const extract = comparableText(page.extract);
    const titleWords = new Set(title.match(/[\p{L}\p{N}]+/gu) ?? []);
    const extractWords = new Set(extract.match(/[\p{L}\p{N}]+/gu) ?? []);
    const hasMatch = (term, text, words) => /\p{Script=Han}/u.test(term)
      ? text.includes(term)
      : words.has(term);
    const titleMatches = terms.filter((term) => hasMatch(term, title, titleWords)).length;
    const extractMatches = terms.filter((term) => hasMatch(term, extract, extractWords)).length;
    return {
      page,
      index: page.index ?? index,
      titleMatches,
      extractMatches,
      score: titleMatches * 3 + extractMatches
    };
  })
    .filter((result) => result.titleMatches > 0
      && result.titleMatches + result.extractMatches >= Math.min(2, terms.length))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, 2)
    .map(({ page }) => ({
      title: String(page.title ?? "").slice(0, 200),
      extract: String(page.extract ?? "").replace(/\s+/g, " ").slice(0, 800),
      url: typeof page.fullurl === "string" ? page.fullurl : `https://${page.host}.wikipedia.org/?curid=${page.pageid}`
    }))
    .filter((page) => page.title && page.extract && /^https:\/\/[a-z]+\.wikipedia\.org\//.test(page.url));
}

export class WebSearchError extends Error {
  constructor(message, code = "WEB_SEARCH_ERROR") {
    super(message);
    this.name = "WebSearchError";
    this.code = code;
  }
}

export class WebSearchProvider {
  async search(query, language = "en-US", { signal } = {}) {
    const normalizedQuery = String(query ?? "").trim().slice(0, 300);
    if (!normalizedQuery) throw new TypeError("Enter a search query.");
    if (globalThis.navigator?.onLine === false) {
      throw new WebSearchError("Internet search is unavailable while offline.", "OFFLINE");
    }

    const shortLanguage = language.split("-")[0];
    const host = LANGUAGE_HOSTS[shortLanguage] ?? "en";
    const searchTerms = extractQueryTerms(normalizedQuery);
    const searchQuery = searchTerms.length ? searchTerms.join(" ") : normalizedQuery;
    const url = new URL(`https://${host}.wikipedia.org/w/api.php`);
    url.search = new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: searchQuery,
      gsrnamespace: "0",
      gsrlimit: "5",
      prop: "extracts|info",
      exintro: "1",
      explaintext: "1",
      exsentences: "3",
      inprop: "url",
      format: "json",
      origin: "*"
    });

    let response;
    try {
      response = await fetch(url, { signal, headers: { Accept: "application/json" } });
    } catch (error) {
      if (error?.name === "AbortError") throw error;
      throw new WebSearchError("Could not reach Wikipedia search. Check your connection.", "NETWORK_ERROR");
    }
    if (!response.ok) {
      throw new WebSearchError(`Wikipedia search returned HTTP ${response.status}.`, "HTTP_ERROR");
    }
    const payload = await response.json();
    const pages = Object.values(payload?.query?.pages ?? {})
      .sort((left, right) => (left.index ?? 0) - (right.index ?? 0))
      .map((page) => ({ ...page, host }));
    return rankRelevantResults(pages, normalizedQuery);
  }
}
