// This separate module worker runs inference on the visitor's device.
// No prompt or project brief is sent to an inference endpoint.
let generator = null;
let loading = false;
let generating = false;
function reply(type, extra = {}) { self.postMessage({ type, ...extra }); }
self.onmessage = async ({ data }) => {
  if (data?.type === 'init' && !generator && !loading) {
    loading = true;
    try {
      reply('status', { text: 'Loading the local AI runtime…' });
      const { pipeline, env } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      // Single-threaded WASM works without cross-origin isolation on static hosting.
      if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.numThreads = 1;
      const progress_callback = (progress) => {
        if (progress.status === 'progress' && /\.onnx$|\.onnx_data$/.test(progress.file || '')) {
          reply('progress', { progress: Math.max(0, Math.min(100, Number(progress.progress) || 0)), text: 'Downloading the AI model' });
        } else if (progress.status === 'initiate') {
          reply('status', { text: 'Preparing model files…' });
        } else if (progress.status === 'done' && /\.onnx$/.test(progress.file || '')) {
          reply('status', { text: 'Initialising downloaded model…' });
        }
      };
      let device = 'wasm';
      try { if (self.navigator?.gpu && await self.navigator.gpu.requestAdapter()) device = 'webgpu'; } catch {}
      const config = { dtype: 'q4', progress_callback };
      try {
        generator = await pipeline('text-generation', 'onnx-community/Qwen2.5-0.5B-Instruct', { ...config, device });
      } catch (error) {
        if (device !== 'webgpu') throw error;
        device = 'wasm';
        reply('status', { text: 'Graphics acceleration unavailable. Trying CPU mode…' });
        generator = await pipeline('text-generation', 'onnx-community/Qwen2.5-0.5B-Instruct', { ...config, device });
      }
      reply('ready', { device });
    } catch (error) {
      reply('error', { text: 'The model could not load. Check the connection, available memory and browser support, then try again.' });
    } finally { loading = false; }
    return;
  }
  if (data?.type !== 'prompt') return;
  const id = data.id;
  if (!generator || generating) { reply('promptError', { id, text: 'The AI model is not ready.' }); return; }
  generating = true;
  try {
    const output = await generator([
      { role: 'system', content: String(data.system || '').slice(0, 2100) },
      { role: 'user', content: String(data.prompt || '').slice(0, 8500) },
    ], { max_new_tokens: 360, do_sample: true, temperature: 0.65, top_p: 0.90, return_full_text: false, repetition_penalty: 1.12 });
    const value = output?.[0]?.generated_text;
    const text = typeof value === 'string' ? value : Array.isArray(value) ? value.filter(x => x.role === 'assistant').at(-1)?.content : '';
    if (!text || typeof text !== 'string') throw Error('No model response');
    reply('response', { id, text: text.trim() });
  } catch { reply('promptError', { id, text: 'Local AI could not generate this response.' }); }
  finally { generating = false; }
};
