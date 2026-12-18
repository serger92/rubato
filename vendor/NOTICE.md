# Third-party code in this folder

`ace.worker.js` comes from the [Songpress Studio](https://huggingface.co/spaces/webml-community/songpress-studio)
Space by webml-community, licensed under the Apache License 2.0 (see `LICENSE-Apache-2.0.txt`).
Libraries bundled inside it keep their own licenses, listed in `LICENSE-Diffusers-js.txt`.

Change made for Rubato: the generate action reads an optional `input.num_inference_steps`
(the original always used 8; 8 is still the default).

`worker-shim.js` was written for Rubato.

The model weights are not in this repository. The browser downloads
[ACE-Step v1.5 XL turbo](https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers) (MIT)
from Hugging Face on first use.
