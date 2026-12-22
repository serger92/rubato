# Third-party code in this folder

`ace.worker.js` comes from the [Songpress Studio](https://huggingface.co/spaces/webml-community/songpress-studio)
Space by webml-community, licensed under the Apache License 2.0 (see `LICENSE-Apache-2.0.txt`).
Libraries bundled inside it keep their own licenses, listed in `LICENSE-Diffusers-js.txt`.

Change made for Rubato: the generate action reads an optional `input.num_inference_steps`
(the original always used 8; 8 is still the default).

`worker-shim.js` was written for Rubato.

`lamejs.js` is `dist/lamejs.js` of [@breezystack/lamejs](https://www.npmjs.com/package/@breezystack/lamejs) 1.2.7,
unmodified, under the LGPL-3.0 (`LICENSE-lamejs.txt`, `LICENSE-LGPL-3.0.txt`, `LICENSE-GPL-3.0.txt`).
Source: https://github.com/shijinyu/lamejs. It is loaded as a separate file, so it can be replaced.

The model weights are not in this repository. The browser downloads
[ACE-Step v1.5 XL turbo](https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers) (MIT)
from Hugging Face on first use.
