# VwuAI

## Giới thiệu / Overview

**VI:** VwuAI là ứng dụng chat AI chạy trực tiếp trên trình duyệt. WebLLM thực hiện suy luận trong Web Worker bằng WebGPU; GGUF có thể chạy bằng WebAssembly. Tin nhắn và suy luận được xử lý trong trình duyệt; ứng dụng không có backend và không gọi API suy luận.

**EN:** VwuAI is a browser-based local AI chat application. WebLLM runs inference in a Web Worker with WebGPU; GGUF models can use WebAssembly. Messages and inference are processed in the browser; the app has no backend and does not call an inference API.

## Chạy cục bộ / Run locally

**VI:** Dùng bất kỳ static file server nào để phục vụ thư mục này, sau đó mở URL `http://localhost` tương ứng. ES modules và Service Worker cần secure context; `localhost` được hỗ trợ.

**EN:** Serve this directory with any static file server, then open its `http://localhost` URL. ES modules and service workers require a secure context; `localhost` is supported.

## Triển khai GitHub Pages / Deploy to GitHub Pages

**VI:**
1. Đẩy dự án lên GitHub.
2. Mở **Settings → Pages** trong repository.
3. Ở **Build and deployment**, chọn **Deploy from a branch**.
4. Chọn nhánh `main` và thư mục `/ (root)`, rồi lưu.
5. Mở URL Pages được cấp. Đường dẫn tương đối cho phép ứng dụng chạy trong subpath của repository.

Service Worker lưu cache application shell sau lần truy cập đầu tiên thành công để hỗ trợ mở ứng dụng offline. GitHub Pages cung cấp HTTPS.

**EN:**
1. Push the project to GitHub.
2. Open **Settings → Pages** in the repository.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and `/ (root)`, then save.
5. Open the published Pages URL. Relative paths allow the app to run under a repository subpath.

After the first successful visit, the service worker caches the application shell for offline app loading. GitHub Pages provides HTTPS.

## Model cục bộ / Local models

**VI:**
- Model manager liệt kê các model WebLLM đã xác minh theo cấu hình prebuilt chính thức của WebLLM `0.2.89`. Runtime được tải dưới dạng browser ES module từ `esm.run` bên trong inference worker.
- Khi chọn **Load model**, model files được tải từ Hugging Face. Chỉ hiển thị kích thước tải xuống khi đã xác minh; ước tính storage của trình duyệt không đảm bảo còn đủ dung lượng.
- GGUF dùng runtime WebAssembly riêng `@wllama/wllama` phiên bản `4.1.0`. Có thể chọn tệp `.gguf` cục bộ (bao gồm đầy đủ các shard được đánh số) hoặc tìm repository Hugging Face công khai rồi chọn GGUF.
- Kiểm tra Hugging Face chỉ xác nhận repository công khai và tệp GGUF tồn tại, không đảm bảo kiến trúc/tokenizer tương thích. Runtime kiểm tra khi tải model và báo lỗi nếu không hỗ trợ. Không hỗ trợ repository riêng tư hoặc gated.
- WebLLM và GGUF là hai runtime riêng; khi chuyển runtime, chỉ một model được giữ hoạt động. Model manager có thể kiểm tra và xoá cache nếu runtime hỗ trợ.
- Catalog có Qwen3 0.6B và 1.7B hướng tới đa ngôn ngữ (Việt, Nga, Anh, Trung giản thể), cùng SmolLM2 360M nhỏ hơn, chủ yếu hỗ trợ tiếng Anh. Ước tính VRAM là tham khảo; Qwen3 0.6B có mức công bố khoảng 1.4 GB.
- Lần tải đầu cần mạng để lấy runtime/model và có thể cần nhiều dung lượng lưu trữ, RAM hệ thống hoặc bộ nhớ GPU. Repository không kèm model weights.
- WebGPU và khả năng tải model phụ thuộc trình duyệt/thiết bị. Android Qualcomm Adreno không bị chặn; ứng dụng hiển thị cảnh báo tương thích và vẫn thử WebLLM. Nếu xảy ra device-loss, dùng nút fallback để chọn GGUF/WASM chạy trên CPU. Model WebLLM và GGUF dùng định dạng/weights khác nhau, nên không thể giữ nguyên model khi chuyển runtime nếu không có tệp GGUF tương thích. Một số browser ẩn thông tin GPU nên cảnh báo chỉ ở mức best-effort.
- Browser có thể giữ runtime/model artifacts trong cache theo chính sách lưu trữ của mình. Dữ liệu hội thoại và cài đặt được lưu riêng trong IndexedDB.

**EN:**
- The model manager lists verified WebLLM models from the official WebLLM `0.2.89` prebuilt configuration. The runtime is loaded as a browser ES module from `esm.run` inside the inference worker.
- Choosing **Load model** downloads model files from Hugging Face. Download sizes are shown only when verified; browser storage estimates do not guarantee capacity.
- GGUF uses the separate `@wllama/wllama` `4.1.0` WebAssembly runtime. Select local `.gguf` files (including complete numbered shard sets), or find a public Hugging Face repository and choose a GGUF file.
- Hugging Face lookup confirms that a public repository and GGUF file exist; it cannot guarantee architecture/tokenizer compatibility. The runtime checks compatibility while loading and reports failures. Private or gated repositories are not supported.
- WebLLM and GGUF are separate runtimes; only one model remains active when switching between them. The model manager can inspect and remove cached artifacts where supported by the runtime.
- The catalog includes Qwen3 0.6B and 1.7B models intended for Vietnamese, Russian, English, and Simplified Chinese, plus a smaller SmolLM2 360M option focused primarily on English. VRAM estimates are advisory; Qwen3 0.6B has a published estimate of about 1.4 GB.
- The first load requires network access for runtime/model files and may use substantial storage, system memory, or GPU memory. Model weights are not included in this repository.
- WebGPU and model fit depend on the browser and device. Android Qualcomm Adreno devices are not blocked: the app shows a compatibility warning and still attempts WebLLM. If device loss occurs, use the CPU fallback control to choose a GGUF/WASM model. WebLLM and GGUF use different model formats/weights, so switching cannot preserve the same model unless a compatible GGUF file is available. Some browsers hide GPU identity, making the warning best-effort.
- Browsers may retain runtime/model artifacts according to their storage policies. Conversation and setting data are stored separately in IndexedDB.

## Model Center và runtime thích ứng / Model Center and adaptive runtime

**VI:**
- Chọn `AUTO`, `GPU` hoặc `CPU` trong Settings. AUTO thử WebLLM/WebGPU khi browser cấp adapter; khi không có adapter, nó dùng model GGUF/WASM đã cài nếu có. Sau lỗi device-loss/resource được nhận diện, AUTO có thể tải model GGUF riêng đã cài cho các lượt tiếp theo; câu trả lời bị ngắt không tự phát lại. Snapdragon/Adreno không bị ép chạy CPU khi WebGPU hoạt động.
- WebGPU gặp tối đa hai lỗi liên tiếp trước khi app ngừng thử lại trong phiên trang đó. Tải model thành công sẽ đặt lại bộ đếm. CPU cần weights GGUF riêng; WebLLM weights không thể chuyển đổi tự động.
- Model Center kiểm tra GGUF v2/v3, header, architecture, tokenizer và shard được chọn. Metadata chỉ đủ để sàng lọc; tương thích cuối cùng chỉ được biết sau khi runtime Wllama tải model thành công. Tải một shard thiếu sẽ bị từ chối.
- GGUF được stream vào OPFS, metadata được lưu riêng trong IndexedDB. Nếu OPFS không khả dụng, file upload vẫn có thể chạy cho phiên hiện tại nhưng không được cài bền vững. Tải URL yêu cầu HTTPS/CORS; Range resume chỉ hoạt động khi server hỗ trợ và browser để lộ header cần thiết. Checksum SHA-256 là tùy chọn. Hãy chỉ tải từ nguồn tin cậy; browser không thể bảo đảm DNS của mọi hostname luôn trỏ tới IP công khai.
- Catalog mặc định chỉ có các model WebLLM đã được pin theo cấu hình runtime. Chưa thêm thư viện GGUF mặc định vì chưa xác minh được đồng thời license, revision, kích thước và compatibility thực tế của repository GGUF trong môi trường này.
- Ước tính bộ nhớ cho GGUF, khi metadata đủ, chỉ cộng kích thước file và KV cache FP16; không bao gồm runtime/fragmentation. API trình duyệt không cung cấp RAM/VRAM trống chính xác. Không có chỉ số phần trăm CPU/GPU theo tab.

**EN:**
- Choose `AUTO`, `GPU`, or `CPU` in Settings. AUTO tries WebLLM/WebGPU when the browser provides an adapter; without one, it can use an installed GGUF/WASM model. After recognized device-loss/resource failures, AUTO may load a separately installed GGUF for subsequent turns; it does not replay the interrupted answer. Snapdragon/Adreno is not forced onto CPU while WebGPU works.
- WebGPU retries are stopped after two consecutive classified failures in a page session. A successful model load resets the counter. CPU requires separate GGUF weights; WebLLM weights are not converted automatically.
- Model Center checks GGUF v2/v3, header, architecture, tokenizer, and selected shard completeness. Metadata checks are a preflight only; compatibility is confirmed only when Wllama successfully loads the model. Incomplete shard sets are rejected.
- GGUF files stream into OPFS, with separate IndexedDB metadata. If OPFS is unavailable, an uploaded file can still be loaded for the current session but cannot be installed persistently. URL downloads require HTTPS/CORS; Range resume works only when the server supports it and required headers are exposed. SHA-256 verification is optional. Only download from trusted sources; browser code cannot guarantee that every hostname resolves to a public IP.
- The default library currently contains only WebLLM models pinned to the runtime catalog. No default GGUF library was added because this environment could not jointly verify a GGUF repository's license, immutable revision, size, and actual runtime compatibility.
- GGUF memory estimates, when metadata permits, add file size and FP16 KV-cache size only; runtime/fragmentation are excluded. Browser APIs do not expose exact free RAM/VRAM or per-tab CPU/GPU percentages.

For implemented details and remaining constraints, see `IMPLEMENTATION_REPORT.md` and `TEST_REPORT.md`.

## Tính năng và giới hạn / Features and limitations

**VI:**
- Giao diện chat responsive, sáng/tối, nhiều cuộc hội thoại; Markdown an toàn, sao chép code, thời gian tin nhắn, hiển thị token dần và dừng sinh.
- Catalog WebLLM có tìm kiếm, đổi model, theo dõi tiến độ/hủy tải; hỗ trợ tìm GGUF công khai trên Hugging Face, nhập GGUF cục bộ và quản lý cache.
- Có stop marker theo model, phát hiện output lặp, tuần tự hoá yêu cầu sinh và khởi động lại worker khi nhận diện lỗi GPU device-loss. `<think>`/`<analysis>` do model sinh được tách vào hộp suy luận thu gọn và không đưa vào ngữ cảnh của lượt sau. Chế độ ECO/BALANCED/PERFORMANCE áp dụng context window khi model WebLLM hỗ trợ override; context nhỏ hơn có thể giảm bộ nhớ nhưng không khắc phục lỗi kernel/driver Adreno đã biết.
- Có chế độ ngôn ngữ tự động hoặc cố định: Tiếng Việt, Anh Mỹ, Nga, Trung giản thể; thêm chế độ trả lời cẩn trọng. Chỉ dẫn theo từng lượt nhắc model giữ ngôn ngữ yêu cầu dù lịch sử/nguồn dùng ngôn ngữ khác. Đây là hướng dẫn cho model, không đảm bảo chất lượng ngôn ngữ hay độ chính xác.
- Tìm kiếm Wikipedia là tuỳ chọn theo từng tin nhắn. Khi bật, chỉ truy vấn hiện tại được gửi tới Wikipedia, không gửi lịch sử hội thoại. Truy vấn được rút gọn theo chủ đề và kết quả không liên quan bị lọc trước khi đưa vào prompt/dẫn nguồn; Internet cần thiết và tìm kiếm không hoạt động offline.
- Có kiểm tra thủ công WebGPU, Web Workers, IndexedDB, OPFS và ước tính dung lượng trình duyệt.
- Settings hiển thị runtime/backend và vai trò CPU/GPU; phần trăm thật không được browser API cung cấp nên bảng hiển thị `—%`, không phải số đo hoặc ước lượng.
- Renderer hỗ trợ một số Markdown phổ biến và code fence. HTML thô hiển thị dưới dạng văn bản; chưa hỗ trợ bảng và danh sách lồng nhau.
- Hội thoại và cài đặt được lưu trong IndexedDB; model artifacts do runtime/trình duyệt quản lý riêng.

**EN:**
- Responsive light/dark chat UI with multiple conversations; safe Markdown, code copying, timestamps, progressive token output, a collapsed model-reasoning panel, and a stop control.
- Searchable WebLLM catalog, model switching, progress/cancellation controls, public Hugging Face GGUF discovery, local GGUF import, and cache management.
- Includes model-aware stop markers, repeated-output detection, serialized generation requests, and worker reset for recognized GPU device-loss errors. Model-generated `<think>`/`<analysis>` text is separated into a collapsed reasoning panel and excluded from subsequent conversation context. ECO/BALANCED/PERFORMANCE context windows are applied when supported by the selected WebLLM model; a smaller context may reduce memory use but does not fix the known Adreno kernel/driver issue.
- Automatic or fixed reply language settings for Vietnamese, American English, Russian, and Simplified Chinese, plus a careful-answer mode. Per-turn instructions keep the response in the requested language even when sources or earlier answers use another language. These settings guide the model but do not guarantee language quality or factual accuracy.
- Optional Wikipedia search can be enabled per message. When selected, only the current query is sent to Wikipedia; conversation history is not included. Query cleanup and relevance filtering reduce unrelated results, but Wikipedia matches are not independently fact-checked. Internet access is required; search is unavailable offline.
- Manual checks for WebGPU, Web Workers, IndexedDB, OPFS, and estimated browser storage.
- Settings show the active runtime/backend and CPU/GPU roles. Browser APIs do not expose actual per-tab utilization percentages, so the table reports `—%` instead of fabricated measurements.
- The renderer supports common Markdown and fenced code. Raw HTML is shown as text; tables and nested lists are not implemented.
- Conversations and settings persist in IndexedDB; model artifacts are managed separately by the runtime/browser.

## Dữ liệu cục bộ và quyền riêng tư / Local data and privacy

**VI:**
- Hội thoại và cài đặt ứng dụng lưu trong IndexedDB database `vwuai-local`; tin nhắn được tách khỏi model cache.
- Hội thoại được khôi phục sau khi tải lại trang. Export tạo JSON backup đã kiểm tra; import xác thực ID, role, thời gian, giới hạn tin nhắn và định dạng VwuAI.
- Ước tính Storage API chỉ để tham khảo. Quota, eviction và quyền lưu trữ bền vững do trình duyệt kiểm soát.
- Service Worker cache application shell, không cache model weights bên ngoài hoặc tải xuống lớn một cách mặc định.
- Tải model từ Hugging Face và runtime/CDN cần Internet. Nội dung hội thoại riêng tư không được gửi tới các dịch vụ này. Việc xác minh repository chỉ gửi định danh repository; model files được tải trực tiếp. Wikipedia chỉ nhận truy vấn hiện tại khi người dùng bật tìm kiếm.
- Markdown được render bằng text nodes và cú pháp giới hạn; không chèn raw HTML vào DOM.

**EN:**
- Conversations and application settings are stored in the `vwuai-local` IndexedDB database; messages are stored separately from model caches.
- Conversations are restored after reload. Export creates a validated JSON backup; import validates IDs, roles, timestamps, message limits, and the VwuAI format.
- Storage API estimates are informational. Browser quotas, eviction, and persistent-storage permission are controlled by the browser.
- The service worker caches the application shell, not external model weights or large downloads by default.
- Hugging Face model downloads and pinned runtime/CDN requests require Internet access. Private conversation text is not sent to these services. Repository verification sends only repository identifiers; model files are downloaded directly. Wikipedia receives only the current query when search is explicitly enabled.
- Markdown is rendered with text nodes and a restricted syntax renderer; raw HTML is not inserted into the DOM.

## Kiến trúc / Architecture

**VI:**
- `index.html`, `CSS/`: giao diện, bố cục responsive, component và theme.
- `JS/AI/`: kiểm tra khả năng thiết bị, WebLLM/GGUF workers và runtimes, quản lý model, resource estimate và nhận diện tương thích GPU.
- `JS/Chat/`: hội thoại, streaming, giới hạn output lặp và render nội dung an toàn.
- `JS/Language/`: phát hiện/nghiệm chuẩn hoá/kiểm tra ngôn ngữ, dictionaries và tạo prompt dịch; dịch ngữ nghĩa cần model local phù hợp.
- `JS/Memory/`, `JS/Knowledge/`, `JS/Search/`: bộ nhớ IndexedDB, truy xuất tài liệu cục bộ và Wikipedia search bật theo lựa chọn.
- `JS/Storage/local-database.js`: schema IndexedDB và lưu trữ dữ liệu/cài đặt.
- `JS/app.js`: điều phối giao diện và runtime; `sw.js`: cache application shell và fallback điều hướng offline.

**EN:**
- `index.html`, `CSS/`: UI, responsive layout, components, and themes.
- `JS/AI/`: device capability checks, WebLLM/GGUF workers and runtimes, model management, resource estimates, and GPU compatibility detection.
- `JS/Chat/`: conversations, streaming, repeated-output limits, and safe message rendering.
- `JS/Language/`: language detection, normalization, validation, dictionaries, and translation prompt construction; semantic translation requires a compatible local model.
- `JS/Memory/`, `JS/Knowledge/`, `JS/Search/`: IndexedDB memory, local document retrieval, and opt-in Wikipedia search.
- `JS/Storage/local-database.js`: IndexedDB schema and data/settings persistence.
- `JS/app.js`: UI/runtime coordination; `sw.js`: application-shell caching and offline navigation fallback.

## Hỗ trợ trình duyệt và kiểm thử / Browser support and testing

**VI:** WebGPU phụ thuộc trình duyệt và thiết bị; Chromium có WebGPU là mục tiêu chính. Hỗ trợ Firefox/Safari thay đổi theo phiên bản. Cần Web Workers, IndexedDB, Storage API và HTTPS/localhost cho đầy đủ chức năng. GGUF còn phụ thuộc khả năng tương thích của `@wllama/wllama` với kiến trúc model cụ thể.

Qualcomm Adreno trên Android có báo cáo upstream WebLLM device-loss [mlc-ai/web-llm#836](https://github.com/mlc-ai/web-llm/issues/836), với lỗi gồm `A valid external Instance reference no longer exists` và `VK_ERROR_DEVICE_LOST`. Issue được thử nghiệm trên WebLLM `0.2.84` và vẫn mở; đây là bằng chứng tương thích liên quan, không xác nhận mọi model/browser/thiết bị bị ảnh hưởng. App hiện chỉ cảnh báo, không chặn. Nếu inference lỗi, chuyển sang CPU cần tải/chọn model GGUF riêng; phần trăm tải CPU/GPU không khả dụng qua Web APIs.

Kiểm thử browser xác nhận giao diện, cài đặt, model catalog, layout mobile và luồng chat bằng runtime giả lập. Môi trường kiểm thử không có GPU adapter và không truy cập được CDN/model weights nên chưa xác minh tải model thật hay inference streaming bằng WebLLM/GGUF. Không tuyên bố model thật đã chạy thành công. Xử lý reset GPU chỉ áp dụng cho các lỗi đã nhận diện và không đảm bảo khôi phục được mọi browser/driver.

**EN:** WebGPU support depends on the browser and device; Chromium with WebGPU is the primary target. Firefox/Safari support varies by version. Web Workers, IndexedDB, the Storage API, and HTTPS/localhost are required for full functionality. GGUF support also depends on `@wllama/wllama` compatibility with the specific model architecture.

An upstream WebLLM device-loss report exists for Qualcomm Adreno on Android: [mlc-ai/web-llm#836](https://github.com/mlc-ai/web-llm/issues/836). Reported errors include `A valid external Instance reference no longer exists` and `VK_ERROR_DEVICE_LOST`. The issue was tested with WebLLM `0.2.84` and remains open; it is relevant compatibility evidence, not proof that every model/browser/device is affected. The app now warns without blocking. CPU fallback requires a separately selected GGUF model; browser APIs do not expose actual CPU/GPU utilization percentages.

Browser tests verified the UI, settings, model catalog, mobile layout, and chat flow with a mock runtime. The test environment had no GPU adapter and could not access the CDN/model weights, so real model downloads and streamed WebLLM/GGUF inference were not verified. No successful real-model run is claimed. GPU reset handling applies to recognized failures and cannot guarantee recovery on every browser/driver.

## Các giai đoạn nâng cấp / Upgrade modules

| Giai đoạn / Phase | Nội dung / Scope |
|---|---|
| P1 | **VI:** System prompt, context giới hạn, sampling, stop sequence và chống lặp. **EN:** System prompt, bounded context, sampling, stop sequences, and repetition protection. |
| P2 | **VI:** Resource plan ECO/BALANCED/PERFORMANCE, context window, threads và kiểm tra trước khi tải. **EN:** ECO/BALANCED/PERFORMANCE resource plans, context window, threads, and pre-load checks. |
| P3 | **VI:** IndexedDB memory, summary, truy xuất và điều khiển cho người dùng. **EN:** IndexedDB memory, summaries, retrieval, and user controls. |
| P4 | **VI:** Model catalog và tách WebLLM/GGUF runtime. **EN:** Model catalog and separate WebLLM/GGUF runtimes. |
| P5 | **VI:** Chuẩn hoá Unicode, phát hiện ngôn ngữ và nền tảng prompt dịch. **EN:** Unicode normalization, language detection, and translation prompt foundations. |
| P6 | **VI:** Gợi ý runtime theo khả năng thiết bị, lazy workers và huỷ tác vụ. **EN:** Device-aware runtime guidance, lazy workers, and cancellation. |
| P7 | **VI:** Cache application shell có version; model weights vẫn do browser cache quản lý. **EN:** Versioned application-shell caching; model weights remain browser-cache managed. |
| P8 | **VI:** Cài đặt model, hiệu năng, generation, context, memory, theme và storage. **EN:** Model, performance, generation, context, memory, theme, and storage settings. |
| P9 | **VI:** Nhập văn bản, chunking, embedding nhẹ và truy xuất có nguồn. **EN:** Text import, chunking, lightweight embeddings, and source-aware retrieval. |
| P10 | **VI:** Xuất JSONL cho quy trình LoRA/QLoRA bên ngoài. **EN:** JSONL export for external LoRA/QLoRA workflows. |

## Giấy phép và đóng góp / License and contributions

**VI:** Hãy kiểm tra giấy phép của từng model trước khi sử dụng hoặc phân phối. Model weights không nằm trong repository này.

**EN:** Review each model's license before use or redistribution. Model weights are not included in this repository.
