const LANGUAGE_HOSTS = Object.freeze({ vi: "vi", ru: "ru", en: "en", zh: "zh" });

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
    const url = new URL(`https://${host}.wikipedia.org/w/api.php`);
    url.search = new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: normalizedQuery,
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
    return Object.values(payload?.query?.pages ?? {})
      .sort((left, right) => (left.index ?? 0) - (right.index ?? 0))
      .map((page) => ({
        title: String(page.title ?? "").slice(0, 200),
        extract: String(page.extract ?? "").replace(/\s+/g, " ").slice(0, 1200),
        url: typeof page.fullurl === "string" ? page.fullurl : `https://${host}.wikipedia.org/?curid=${page.pageid}`
      }))
      .filter((page) => page.title && page.extract && /^https:\/\/[a-z]+\.wikipedia\.org\//.test(page.url))
      .slice(0, 5);
  }
}
