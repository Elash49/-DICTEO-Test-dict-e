// Le micro. Défaut connu de Safari (https://bugs.webkit.org/show_bug.cgi?id=321436) : après un premier
// arrêt, les écoutes suivantes restent muettes, sans erreur. On n'arrête donc jamais l'écoute
// volontairement : « pause » laisse le micro ouvert et ignore ce qui est dit.
(function (racine) {
  "use strict";

  // Trie les textes envoyés par l'iPhone : chaque morceau final n'est rendu qu'une fois,
  // et ce qui est dit pendant une pause est ignoré.
  function creerFiltre() {
    let morceaux = [], traites = 0, enPause = false, dejaDit = { index: -1, texte: "" };
    const texte = i => {
      const t = morceaux[i].texte;
      return (i === dejaDit.index && t.startsWith(dejaDit.texte) ? t.slice(dejaDit.texte.length) : t).trim();
    };
    const provisoire = () => morceaux.slice(traites).map((m, k) => texte(traites + k)).filter(Boolean).join(" ");
    return {
      recevoir(liste) {
        morceaux = liste;
        const finals = [];
        while (traites < morceaux.length && morceaux[traites].final) finals.push(texte(traites++));
        return enPause ? { final: "", provisoire: "" } : { final: finals.filter(Boolean).join(" "), provisoire: provisoire() };
      },
      // Rend le texte pas encore confirmé, pour ne pas le perdre.
      pause() { const reste = provisoire(); enPause = true; return reste; },
      reprendre() {
        enPause = false;
        // Un morceau commencé pendant la pause peut continuer après : on retire son début.
        if (morceaux[traites]) dejaDit = { index: traites, texte: morceaux[traites].texte };
      },
      provisoire
    };
  }

  const ERREURS = {
    "not-allowed": "Micro refusé. Touche Parler et accepte la demande.",
    "service-not-allowed": "Dictée bloquée. Active Dictée dans Réglages > Général > Clavier.",
    "audio-capture": "Le micro n'est pas disponible.",
    "network": "Problème de réseau : la dictée s'est arrêtée."
  };

  // surEtat("attente" | "ecoute" | "arret" | "pause"), surTexte(final, provisoire),
  // surPause(reste), surFin(message, reste)
  function ecouter({ surEtat, surTexte, surPause, surFin }) {
    const Reco = racine.SpeechRecognition || racine.webkitSpeechRecognition;
    if (!Reco) { surFin("Ce navigateur ne propose pas la dictée. Utilise la saisie au clavier.", ""); return null; }

    const reco = new Reco(), filtre = creerFiltre();
    reco.lang = "fr-FR";
    reco.continuous = true;
    reco.interimResults = true;
    let finie = false, etat = "attente", minuteur = 0, verrou = null;
    const passer = e => { etat = e; surEtat(e); };

    function finir(message) {
      if (finie) return;
      finie = true;
      clearInterval(minuteur);
      if (verrou) verrou.release().catch(() => {});
      try { reco.abort(); } catch (e) {}
      surFin(message, etat === "pause" ? "" : filtre.provisoire());
    }

    reco.onstart = reco.onaudiostart = () => { if (!finie && etat === "attente") passer("ecoute"); };
    reco.onresult = e => {
      if (finie) return;
      const lu = filtre.recevoir(Array.from(e.results, r => ({ texte: r[0].transcript, final: r.isFinal })));
      if (etat !== "pause") surTexte(lu.final, lu.provisoire);
    };
    reco.onerror = e => {
      if (e.error === "no-speech" || e.error === "aborted") return;   // « end » suit
      finir(ERREURS[e.error] || `Erreur de dictée : ${e.error}`);
    };
    reco.onend = () => finir("Le micro s'est arrêté. Touche Parler pour continuer.");

    passer("attente");
    try { reco.start(); } catch (e) { finir("La dictée n'a pas démarré. Touche Parler."); return null; }

    // Garde l'écran allumé pendant l'écoute, si le téléphone le permet.
    if (navigator.wakeLock) navigator.wakeLock.request("screen").then(v => { finie ? v.release() : verrou = v; }).catch(() => {});

    return {
      pause() {
        if (finie || etat !== "ecoute") return;
        passer("arret");
        // L'iPhone écrit avec un peu de retard : on lui laisse le temps de finir la dernière ligne.
        const debut = Date.now();
        minuteur = setInterval(() => {
          const duree = Date.now() - debut;
          if (duree < 800 || (filtre.provisoire() && duree < 2500)) return;
          clearInterval(minuteur);
          const reste = filtre.pause();
          passer("pause");
          surPause(reste);
        }, 100);
      },
      reprendre() { if (!finie && etat === "pause") { filtre.reprendre(); passer("ecoute"); } },
      couper: finir
    };
  }

  const api = { ecouter, creerFiltre };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else racine.Micro = api;
})(typeof self !== "undefined" ? self : this);
