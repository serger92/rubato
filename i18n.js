// FR / EN strings. Static markup uses data-i18n (text), data-i18n-ph (placeholder),
// data-i18n-title (title + aria-label). Dynamic text goes through say(el, key, args)
// so it can be re-rendered when the language changes.

const STRINGS = {
  en: {
    "app.tagline": "Text-to-music that runs on your own GPU. Nothing leaves your browser.",
    "theme.label": "Colour theme",
    "theme.nocturne": "Nocturne", "theme.lagoon": "Lagoon", "theme.neon": "Neon", "theme.glacier": "Glacier", "theme.lilac": "Lilac",
    "lang.label": "Language", "settings.title": "Settings",
    "dock.style": "Style", "dock.lyrics": "Lyrics", "dock.adv": "Advanced", "dock.toggle": "Show or hide the composer",
    "field.takes": "Takes", "track.more": "More actions",
    "gen.gpuLost": "The graphics card stopped responding (often a lack of video memory). Load the model again; shorter tracks or low-VRAM mode help.", "gen.noCache": "Low-VRAM mode needs the whole model cached, and the browser is out of space for it. Free some disk space, or unload the model, turn off low-VRAM mode and load it again.", "lcd.idle": "not loaded", "lcd.loading": "loading…", "lcd.ready": "ready", "lcd.generating": "working", "lcd.lowvram": "low VRAM",

    "model.title": "Model",
    "model.loadAnyway": "Load anyway",
    "compat.ok": "This device looks suitable. Graphics memory can't be checked in advance.",
    "compat.phone": "On a phone or tablet the model will very probably not run: it needs a computer with a recent graphics card.",
    "compat.software": "No graphics card is being used here, only software rendering: it would be extremely slow.",
    "compat.memory": "This device reports {n} GB of memory. That is little for this model, so the page may crash.",
    "compat.space": "The browser allows about {quota} GB here and the model needs {total} GB. Low-VRAM mode needs the whole model stored: free some disk space, or turn it off.",
    "compat.noCache": "The browser allows about {quota} GB here and the model needs {total} GB: it can run, but will be downloaded again on each visit.",
    "update.ready": "A new version of Rubato is ready.", "update.readyModel": "A new version of Rubato is ready. The model will have to be loaded again from the cache.",
    "update.now": "Update", "update.later": "Later",
    "install.title": "App", "install.btn": "Install Rubato", "install.hint": "Its own window and icon. Your tracks and the model are shared with this browser.",
    "install.safari": "In Safari: File menu, then “Add to Dock”. The app will have its own storage: save your tracks here, restore them there, and the model will be downloaded again.",
    "backup.title": "Backup", "backup.hint": "Your tracks exist only in this browser. Save them to a file to keep them or move them.",
    "backup.save": "Save all", "backup.load": "Restore", "backup.loadLong": "Restore a backup",
    "backup.nothing": "No tracks to save yet.", "backup.saving": "Preparing the file: {i} of {n}…", "backup.loading": "Restoring: {i} of {n}…",
    "backup.saved": "File ready: {n} tracks, {size}. It goes to your downloads.", "backup.saved1": "File ready: 1 track, {size}. It goes to your downloads.",
    "backup.added": "Tracks restored: {n}.", "backup.skipped": "Already here: {n}.", "backup.unreadable": "Unreadable: {n}.",
    "backup.full": "Stopped: browser storage is full.",
    "backup.badFile": "This file isn't a Rubato backup, or it is damaged.", "backup.newer": "This backup comes from a newer version of Rubato. Reload the page and try again.",
    "backup.tooBig": "Too many tracks for one file (4 GB maximum). Delete some, then try again.",
    "backup.failed": "The backup didn't work. Browser storage may be full: free some space, then try again.",
    "ex.title": "Examples", "ex.hint": "Made with Rubato, unedited.", "ex.reuse": "Use these settings",
    "model.idle": "ACE-Step 1.5 XL turbo. About 10.7 GB, downloaded once and then cached.",
    "model.load": "Load model", "model.cancel": "Cancel", "model.unload": "Unload",
    "model.lowvram": "Low-VRAM mode",
    "model.lowvramTip": "Keeps weights in system memory and moves them to the GPU when needed. Slower, but needs less GPU memory.",
    "model.checking": "Checking WebGPU…", "model.starting": "Starting…",
    "model.downloading": "Downloading the {part}", "model.reading": "Reading the {part} from cache", "model.preparing": "Preparing the {part}",
    "part.text_encoder": "text encoder", "part.condition_encoder": "condition encoder", "part.transformer": "transformer", "part.vae": "audio decoder",
    "model.bytes": "{done} of {total} GB", "model.speed": "{done} of {total} GB at {speed} MB/s",
    "model.retry": "Network hiccup, retrying (attempt {n})…",
    "model.ready": "Ready. The weights are cached for next time.",
    "model.unloading": "Unloading…", "model.unloaded": "Unloaded.", "model.cancelled": "Loading cancelled.",
    "model.tryLowVram": "Short on GPU memory? Turn on Low-VRAM mode and load again.",
    "model.crashed": "The model stopped after an error. Load it again.",
    "model.crashedQueue": "The model stopped after an error. Load it again to resume the queue.",
    "gpu.none": "This browser has no WebGPU. Use Chrome or Edge 113+, or Safari 26+.",
    "gpu.noAdapter": "No WebGPU adapter found. The GPU may be blocklisted or disabled.",
    "gpu.failed": "WebGPU check failed: {msg}",

    "compose.title": "Describe your track",
    "presets.label": "Start from",
    "preset.lofi": "Lo-fi study", "preset.indie": "Indie pop", "preset.chanson": "French chanson", "preset.cinematic": "Cinematic", "preset.synthwave": "Synthwave",
    "field.style": "Style and sound",
    "field.stylePh": "Warm lo-fi hip hop, dusty Rhodes chords, vinyl crackle, lazy swung drums…",
    "field.lyrics": "Lyrics",
    "field.lyricsHint": "Mark sections with [Verse], [Chorus]… or write [Instrumental].",
    "field.duration": "Length", "field.seconds": "{n} s",
    "field.bpm": "Tempo (BPM)", "field.key": "Key", "field.timesig": "Time signature",
    "field.vocal": "Vocal language", "field.seed": "Seed", "field.auto": "auto", "field.random": "random",
    "field.dice": "Pick a random seed",
    "ts.auto": "Auto",
    "vl.en": "English", "vl.fr": "French", "vl.es": "Spanish", "vl.de": "German", "vl.it": "Italian",
    "vl.pt": "Portuguese", "vl.ja": "Japanese", "vl.ko": "Korean", "vl.zh": "Chinese", "vl.ru": "Russian",
    "adv.title": "Fine-tuning",
    "adv.speed": "Speed", "adv.speedTip": "Fewer diffusion steps: faster, possibly less detailed. Listen and compare.", "adv.shift": "Shift",
    "adv.note": "Quality runs the model's usual 8 steps. Fast saves about a third of the time on a warm model; quality may drop, so compare by ear.", "speed.8": "Quality · 8 steps", "speed.6": "Balanced · 6 steps", "speed.4": "Fast · 4 steps", "track.steps": "{n} steps",
    "takes.1": "1 take", "takes.n": "{n} variations",
    "takes.tip": "Generate several takes of the same settings, each with its own seed.",

    "gen.generate": "Generate", "gen.add": "Add to queue", "gen.stop": "Stop this one",
    "gen.needModel": "Load the model to start.", "gen.ready": "Ready.",
    "gen.preparing": "Preparing", "stage.text_encoder": "Reading your description", "stage.condition_encoder": "Setting the lyrics",
    "stage.transformer": "Composing", "stage.denoise": "Composing", "stage.vae": "Rendering audio",
    "gen.step": "step {s} of {t}", "gen.take": "take {i} of {n}",
    "gen.done": "Done in {s} s.", "gen.doneN": "{n} variations done in {s} s.",
    "gen.stopped": "Stopped.", "gen.stoppedKept": "Stopped. {n} kept.",

    "queue.title": "Up next", "queue.count": "{n} waiting", "queue.clear": "Clear", "queue.remove": "Remove from queue",
    "queue.vars": "{n} variations",

    "tracks.title": "Your tracks",
    "tracks.empty": "Generated tracks appear here and stay saved in this browser.",
    "tracks.clear": "Clear history",
    "tracks.confirm": "Delete every track in your history? This can't be undone.",
    "track.play": "Play", "track.pause": "Pause", "track.seek": "Click or drag to move through the track",
    "track.take": "take {v}", "track.seed": "seed {s}", "track.secs": "{n} s", "track.bpm": "{n} BPM",
    "track.made": "made in {s} s", "track.notSaved": "Not saved: browser storage is full",
    "track.edit": "Edit the sound", "track.edited": "edited",
    "edit.title": "Edit “{title}”", "edit.wave": "Drag the ends to trim, click in the middle to move the playhead",
    "edit.start": "Start", "edit.end": "End", "edit.fadeIn": "Fade in", "edit.fadeOut": "Fade out",
    "edit.trim": "Trim silence", "edit.reset": "Back to the original", "edit.level": "Even out the volume",
    "edit.levelInfo": "Volume changed by {db} dB, to match the other evened-out tracks.",
    "edit.levelCapped": "Volume changed by {db} dB: the most possible without distortion.",
    "edit.note": "The original is kept: you can come back to it any time.", "edit.cancel": "Cancel", "edit.save": "Save",
    "track.reuse": "Reuse settings", "track.delete": "Delete", "track.mp3Fail": "MP3 failed",

    "footer.model": "Model: {model} (MIT). WebGPU runtime from {space} (Apache-2.0), see {licenses}. MP3 export uses {lame} (LGPL-3.0), loaded from jsDelivr on first use.",
    "footer.licenses": "licenses",
    "tags.title": "Tags", "tags.hint": "Click to add to the description (in English, for the model).",
    "tags.genre": "Genre", "tags.mood": "Mood", "tags.inst": "Instruments", "tags.voice": "Voice", "tags.prod": "Production",
    "cmp.label": "Compare takes", "cmp.tip": "Switch to take {n} at the same moment",
    "toast.deleted": "Deleted “{title}”.", "toast.undo": "Undo",
    "eta.left": "about {t} left", "eta.almost": "almost done",
    "queue.countEta": "{n} waiting, about {t} in total",
    "title.ready": "✓ {n} ready – Rubato", "title.ready1": "✓ 1 ready – Rubato",
    "notify.one": "Your track is ready", "notify.many": "{n} tracks are ready",
    "lib.search": "Search titles, descriptions and lyrics", "lib.favs": "Favourites", "lib.noMatch": "No track matches.",
    "track.fav": "Add to favourites", "track.unfav": "Remove from favourites", "track.rename": "Rename",
    "storage.line": "{n} tracks, {size}.", "storage.line1": "1 track, {size}.", "storage.browser": "Browser storage: {used} of {quota} used, model included.",
    "storage.tidy": "Delete non-favourites",
    "storage.confirm": "Delete the {n} tracks that aren't favourites ({size})? This can't be undone.", "storage.confirm1": "Delete the one track that isn't a favourite ({size})? This can't be undone.",
    "unit.kb": "KB", "unit.mb": "MB", "unit.gb": "GB",
    "lyr.count": "{w} words for {d} s.",
    "lyr.tooLong": "{w} words is a lot for {d} s: the model may rush or skip lines. Try about {need} s.",
    "lyr.insert": "Insert {tag}",
  },
  fr: {
    "app.tagline": "De la musique à partir d'un texte, calculée par votre carte graphique. Rien ne quitte votre navigateur.",
    "theme.label": "Thème de couleurs",
    "theme.nocturne": "Nocturne", "theme.lagoon": "Lagune", "theme.neon": "Néon", "theme.glacier": "Glacier", "theme.lilac": "Lilas",
    "lang.label": "Langue", "settings.title": "Réglages",
    "dock.style": "Style", "dock.lyrics": "Paroles", "dock.adv": "Avancé", "dock.toggle": "Afficher ou masquer la zone de création",
    "field.takes": "Prises", "track.more": "Plus d'actions",
    "gen.gpuLost": "La carte graphique a cessé de répondre (souvent par manque de mémoire vidéo). Rechargez le modèle ; des morceaux plus courts ou le mode faible VRAM aident.", "gen.noCache": "Le mode faible VRAM doit garder tout le modèle en cache, et le navigateur manque de place. Libérez de l'espace disque, ou déchargez le modèle, désactivez le mode faible VRAM et rechargez-le.", "lcd.idle": "non chargé", "lcd.loading": "chargement…", "lcd.ready": "prêt", "lcd.generating": "au travail", "lcd.lowvram": "faible VRAM",

    "model.title": "Modèle",
    "model.loadAnyway": "Charger quand même",
    "compat.ok": "Cet appareil semble convenir. La mémoire graphique ne peut pas être vérifiée à l'avance.",
    "compat.phone": "Sur un téléphone ou une tablette, le modèle ne fonctionnera très probablement pas : il faut un ordinateur avec une carte graphique récente.",
    "compat.software": "Aucune carte graphique n'est utilisée ici, seulement un rendu logiciel : ce serait extrêmement lent.",
    "compat.memory": "Cet appareil annonce {n} Go de mémoire. C'est peu pour ce modèle, la page risque de planter.",
    "compat.space": "Le navigateur autorise environ {quota} Go ici et le modèle demande {total} Go. Le mode faible VRAM doit stocker tout le modèle : libérez de l'espace disque, ou désactivez-le.",
    "compat.noCache": "Le navigateur autorise environ {quota} Go ici et le modèle demande {total} Go : il peut fonctionner, mais sera retéléchargé à chaque visite.",
    "update.ready": "Une nouvelle version de Rubato est prête.", "update.readyModel": "Une nouvelle version de Rubato est prête. Il faudra recharger le modèle depuis le cache.",
    "update.now": "Mettre à jour", "update.later": "Plus tard",
    "install.title": "Application", "install.btn": "Installer Rubato", "install.hint": "Une fenêtre et une icône à part. Vos morceaux et le modèle restent partagés avec ce navigateur.",
    "install.safari": "Dans Safari : menu Fichier, puis « Ajouter au Dock ». L'app aura son propre stockage : sauvegardez vos morceaux ici, restaurez-les là-bas, et le modèle sera téléchargé à nouveau.",
    "backup.title": "Sauvegarde", "backup.hint": "Vos morceaux n'existent que dans ce navigateur. Enregistrez-les dans un fichier pour les garder ou les transférer.",
    "backup.save": "Tout sauvegarder", "backup.load": "Restaurer", "backup.loadLong": "Restaurer une sauvegarde",
    "backup.nothing": "Aucun morceau à sauvegarder pour l'instant.", "backup.saving": "Préparation du fichier : {i} sur {n}…", "backup.loading": "Restauration : {i} sur {n}…",
    "backup.saved": "Fichier prêt : {n} morceaux, {size}. Il va dans vos téléchargements.", "backup.saved1": "Fichier prêt : 1 morceau, {size}. Il va dans vos téléchargements.",
    "backup.added": "Morceaux restaurés : {n}.", "backup.skipped": "Déjà présents : {n}.", "backup.unreadable": "Illisibles : {n}.",
    "backup.full": "Arrêt : le stockage du navigateur est plein.",
    "backup.badFile": "Ce fichier n'est pas une sauvegarde Rubato, ou il est abîmé.", "backup.newer": "Cette sauvegarde vient d'une version plus récente de Rubato. Rechargez la page et réessayez.",
    "backup.tooBig": "Trop de morceaux pour un seul fichier (4 Go maximum). Supprimez-en, puis réessayez.",
    "backup.failed": "La sauvegarde n'a pas marché. Le stockage du navigateur est peut-être plein : libérez de la place, puis réessayez.",
    "ex.title": "Exemples à écouter", "ex.hint": "Générés avec Rubato, sans retouche.", "ex.reuse": "Utiliser ces réglages",
    "model.idle": "ACE-Step 1.5 XL turbo. Environ 10,7 Go, téléchargés une fois puis gardés en cache.",
    "model.load": "Charger le modèle", "model.cancel": "Annuler", "model.unload": "Décharger",
    "model.lowvram": "Mode faible VRAM",
    "model.lowvramTip": "Garde les poids en mémoire système et les envoie au GPU au besoin. Plus lent, mais demande moins de mémoire graphique.",
    "model.checking": "Vérification de WebGPU…", "model.starting": "Démarrage…",
    "model.downloading": "Téléchargement : {part}", "model.reading": "Lecture du cache : {part}", "model.preparing": "Préparation : {part}",
    "part.text_encoder": "encodeur de texte", "part.condition_encoder": "encodeur de conditions", "part.transformer": "transformeur", "part.vae": "décodeur audio",
    "model.bytes": "{done} sur {total} Go", "model.speed": "{done} sur {total} Go à {speed} Mo/s",
    "model.retry": "Coupure réseau, nouvel essai ({n})…",
    "model.ready": "Prêt. Les poids sont en cache pour la prochaine fois.",
    "model.unloading": "Déchargement…", "model.unloaded": "Déchargé.", "model.cancelled": "Chargement annulé.",
    "model.tryLowVram": "Pas assez de mémoire graphique ? Activez le mode faible VRAM et rechargez.",
    "model.crashed": "Le modèle s'est arrêté après une erreur. Rechargez-le.",
    "model.crashedQueue": "Le modèle s'est arrêté après une erreur. Rechargez-le pour reprendre la file.",
    "gpu.none": "Ce navigateur n'a pas WebGPU. Utilisez Chrome ou Edge 113+, ou Safari 26+.",
    "gpu.noAdapter": "Aucun adaptateur WebGPU trouvé. Le GPU est peut-être bloqué ou désactivé.",
    "gpu.failed": "Échec de la vérification WebGPU : {msg}",

    "compose.title": "Décrivez votre morceau",
    "presets.label": "Partir de",
    "preset.lofi": "Lo-fi pour bosser", "preset.indie": "Pop indé", "preset.chanson": "Chanson française", "preset.cinematic": "Cinématique", "preset.synthwave": "Synthwave",
    "field.style": "Style et son",
    "field.stylePh": "Hip-hop lo-fi chaleureux, accords de Rhodes poussiéreux, craquements de vinyle, batterie nonchalante…",
    "field.lyrics": "Paroles",
    "field.lyricsHint": "Balisez les parties avec [Verse], [Chorus]… ou écrivez [Instrumental].",
    "field.duration": "Durée", "field.seconds": "{n} s",
    "field.bpm": "Tempo (BPM)", "field.key": "Tonalité", "field.timesig": "Mesure",
    "field.vocal": "Langue du chant", "field.seed": "Graine", "field.auto": "auto", "field.random": "aléatoire",
    "field.dice": "Tirer une graine au hasard",
    "ts.auto": "Auto",
    "vl.en": "Anglais", "vl.fr": "Français", "vl.es": "Espagnol", "vl.de": "Allemand", "vl.it": "Italien",
    "vl.pt": "Portugais", "vl.ja": "Japonais", "vl.ko": "Coréen", "vl.zh": "Chinois", "vl.ru": "Russe",
    "adv.title": "Réglages fins",
    "adv.speed": "Vitesse", "adv.speedTip": "Moins d'étapes de diffusion : plus rapide, peut-être moins détaillé. Écoutez et comparez.", "adv.shift": "Décalage (shift)",
    "adv.note": "Qualité utilise les 8 étapes habituelles du modèle. Rapide fait gagner environ un tiers du temps une fois le modèle chaud ; la qualité peut baisser, comparez à l'oreille.", "speed.8": "Qualité · 8 étapes", "speed.6": "Équilibrée · 6 étapes", "speed.4": "Rapide · 4 étapes", "track.steps": "{n} étapes",
    "takes.1": "1 prise", "takes.n": "{n} variantes",
    "takes.tip": "Générer plusieurs prises avec les mêmes réglages, chacune avec sa graine.",

    "gen.generate": "Générer", "gen.add": "Ajouter à la file", "gen.stop": "Arrêter celui-ci",
    "gen.needModel": "Chargez le modèle pour commencer.", "gen.ready": "Prêt.",
    "gen.preparing": "Préparation", "stage.text_encoder": "Lecture de la description", "stage.condition_encoder": "Mise en place des paroles",
    "stage.transformer": "Composition", "stage.denoise": "Composition", "stage.vae": "Rendu audio",
    "gen.step": "étape {s} sur {t}", "gen.take": "prise {i} sur {n}",
    "gen.done": "Terminé en {s} s.", "gen.doneN": "{n} variantes terminées en {s} s.",
    "gen.stopped": "Arrêté.", "gen.stoppedKept": "Arrêté. {n} conservée(s).",

    "queue.title": "À suivre", "queue.count": "{n} en attente", "queue.clear": "Vider", "queue.remove": "Retirer de la file",
    "queue.vars": "{n} variantes",

    "tracks.title": "Vos morceaux",
    "tracks.empty": "Les morceaux générés apparaissent ici et restent enregistrés dans ce navigateur.",
    "tracks.clear": "Effacer l'historique",
    "tracks.confirm": "Supprimer tous les morceaux de l'historique ? C'est définitif.",
    "track.play": "Lire", "track.pause": "Pause", "track.seek": "Cliquez ou glissez pour vous déplacer dans le morceau",
    "track.take": "prise {v}", "track.seed": "graine {s}", "track.secs": "{n} s", "track.bpm": "{n} BPM",
    "track.made": "généré en {s} s", "track.notSaved": "Non enregistré : stockage du navigateur plein",
    "track.edit": "Retoucher le son", "track.edited": "retouché",
    "edit.title": "Retoucher « {title} »", "edit.wave": "Glissez les bords pour couper, cliquez au milieu pour déplacer la lecture",
    "edit.start": "Début", "edit.end": "Fin", "edit.fadeIn": "Fondu d'entrée", "edit.fadeOut": "Fondu de sortie",
    "edit.trim": "Couper les silences", "edit.reset": "Revenir à l'original", "edit.level": "Égaliser le volume",
    "edit.levelInfo": "Volume modifié de {db} dB, pour s'accorder aux autres morceaux égalisés.",
    "edit.levelCapped": "Volume modifié de {db} dB : le maximum possible sans saturer.",
    "edit.note": "L'original est conservé : vous pouvez y revenir à tout moment.", "edit.cancel": "Annuler", "edit.save": "Enregistrer",
    "track.reuse": "Réutiliser les réglages", "track.delete": "Supprimer", "track.mp3Fail": "Échec MP3",

    "footer.model": "Modèle : {model} (MIT). Moteur WebGPU de {space} (Apache-2.0), voir les {licenses}. L'export MP3 utilise {lame} (LGPL-3.0), chargé depuis jsDelivr à la première utilisation.",
    "footer.licenses": "licences",
    "tags.title": "Étiquettes", "tags.hint": "Cliquez pour ajouter à la description (en anglais, pour le modèle).",
    "tags.genre": "Genre", "tags.mood": "Ambiance", "tags.inst": "Instruments", "tags.voice": "Voix", "tags.prod": "Production",
    "cmp.label": "Comparer les prises", "cmp.tip": "Passer à la prise {n} au même moment",
    "toast.deleted": "« {title} » supprimé.", "toast.undo": "Annuler",
    "eta.left": "encore environ {t}", "eta.almost": "presque fini",
    "queue.countEta": "{n} en attente, environ {t} au total",
    "title.ready": "✓ {n} prêts – Rubato", "title.ready1": "✓ 1 prêt – Rubato",
    "notify.one": "Votre morceau est prêt", "notify.many": "{n} morceaux sont prêts",
    "lib.search": "Rechercher dans les titres, descriptions et paroles", "lib.favs": "Favoris", "lib.noMatch": "Aucun morceau ne correspond.",
    "track.fav": "Ajouter aux favoris", "track.unfav": "Retirer des favoris", "track.rename": "Renommer",
    "storage.line": "{n} morceaux, {size}.", "storage.line1": "1 morceau, {size}.", "storage.browser": "Stockage du navigateur : {used} utilisés sur {quota}, modèle compris.",
    "storage.tidy": "Supprimer les non-favoris",
    "storage.confirm": "Supprimer les {n} morceaux qui ne sont pas en favoris ({size}) ? C'est définitif.", "storage.confirm1": "Supprimer le morceau qui n'est pas en favori ({size}) ? C'est définitif.",
    "unit.kb": "Ko", "unit.mb": "Mo", "unit.gb": "Go",
    "lyr.count": "{w} mots pour {d} s.",
    "lyr.tooLong": "{w} mots, c'est beaucoup pour {d} s : le modèle risque de presser ou de sauter des vers. Visez environ {need} s.",
    "lyr.insert": "Insérer {tag}",
  },
};

export let lang = (() => {
  const saved = localStorage.getItem("tapeloop.lang");
  if (saved === "fr" || saved === "en") return saved;
  return (navigator.language || "en").toLowerCase().startsWith("fr") ? "fr" : "en";
})();

const numFmt = () => new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US", { maximumFractionDigits: 2 });
export const num = (x, digits) => digits == null ? numFmt().format(x)
  : new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);

export function t(key, args = {}) {
  const s = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (m, k) => {
    if (!(k in args)) return m; // left for the caller (e.g. footer links)
    const v = args[k];
    return typeof v === "number" ? num(v) : (v ?? "");
  });
}

// Set text on an element and remember how, so setLang() can redo it.
export function say(el, key, args) {
  if (!el) return;
  if (key == null) { delete el.dataset.i18n; delete el.dataset.i18nArgs; el.textContent = ""; return; }
  el.dataset.i18n = key;
  if (args) el.dataset.i18nArgs = JSON.stringify(args); else delete el.dataset.i18nArgs;
  el.textContent = t(key, args);
}

// Raw text (e.g. an error from the model) that has no translation.
export function sayRaw(el, text) {
  delete el.dataset.i18n; delete el.dataset.i18nArgs;
  el.textContent = text;
}

function argsOf(el) {
  if (!el.dataset.i18nArgs) return undefined;
  const a = JSON.parse(el.dataset.i18nArgs);
  // args may reference other keys, e.g. {part: "@part.vae"}
  for (const k in a) if (typeof a[k] === "string" && a[k].startsWith("@")) a[k] = t(a[k].slice(1));
  return a;
}

export function applyI18n(root = document) {
  document.documentElement.lang = lang;
  for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n, argsOf(el));
  for (const el of root.querySelectorAll("[data-i18n-ph]")) el.placeholder = t(el.dataset.i18nPh);
  for (const el of root.querySelectorAll("[data-i18n-title]")) { el.title = t(el.dataset.i18nTitle); el.setAttribute("aria-label", el.title); }
}

const listeners = new Set();
export const onLangChange = (fn) => listeners.add(fn);
export function setLang(l) {
  lang = l;
  localStorage.setItem("tapeloop.lang", l);
  applyI18n();
  for (const fn of listeners) fn(l);
}
