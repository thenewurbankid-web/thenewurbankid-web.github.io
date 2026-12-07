# Qwen3-4B probes: evidence for Bigger

A static page that runs Qwen3-4B (onnx-community/Qwen3-4B-ONNX, q4f16, Apache-2.0) in the browser with WebGPU and reads two
kinds of evidence about a word and its dictionary sentence:

- **probe_scores**: 6 logistic probes (living, touch, do, describing, person, place) on the layer-28 residual stream, mean-pooled
  over the "word: sentence" tokens. They were trained on 5,000 WordNet words and baked into the graph as an extra output. On the
  149 K content words they get 92.1% right.
- **cloze**: logprob of "a" vs "not a" in "X is _ <split>" with 4 worked examples (90.3% on the same words).

These scores are **evidence for Bigger to check, not answers**.

Files: `model/qwen3-4b-q4f16-probe.onnx.gz` is the q4f16 graph plus the probe heads (59 MB, gzip 40 MB; decompressed in the page).
Its 2.8 GB of weights load from huggingface.co/onnx-community/Qwen3-4B-ONNX (public, no account needed). The first load downloads
about 2.8 GB.
