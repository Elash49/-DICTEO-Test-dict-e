// Le micro. Sur l'iPhone testé, une page ne peut écouter qu'UNE fois après son chargement :
// ensuite le micro reste muet. Ce fichier gère donc une seule écoute, et prévient quand elle est finie.
(function (racine) {
  "use strict";
  const ERREURS = {
    "not-allowed": "Micro refusé. Touche Parler et accepte la demande.",
    "service-not-allowed": "Dictée bloquée. Active Dictée dans Réglages > Général > Clavier.",
    "audio-capture": "Le micro n'est pas disponible.",
    "network": "Problème de réseau : la dictée s'est arrêtée."
  };

  // surEtat("attente" | "ecoute" | "arret"), surTexte(final, provisoire), surFin(message, provisoire)
  function ecouter({ surEtat, surTexte, surFin }) {
    const Reco = racine.SpeechRecognition || racine.webkitSpeechRecognition;
    if (!Reco) { surFin("Ce navigateur ne propose pas la dictée. Utilise la saisie au clavier.", ""); return null; }

    const reco = new Reco();
    reco.lang = "fr-FR";
    reco.continuous = true;
    reco.interimResults = true;
    let finie = false, traites = 0, provisoire = "", minuteur = 0, message = "", arretVoulu = false, verrou = null;

    function finir() {
      if (finie) return;
      finie = true;
      clearTimeout(minuteur);
      if (verrou) verrou.release().catch(() => {});
      try { reco.abort(); } catch (e) {}
      surFin(message || (arretVoulu ? "" : "Le micro s'est arrêté. Touche Parler pour continuer."), provisoire);
    }

    reco.onstart = reco.onaudiostart = () => { if (!finie && !arretVoulu) surEtat("ecoute"); };
    reco.onresult = e => {
      if (finie) return;
      // Un morceau final n'est lu qu'une fois, même si l'iPhone le renvoie.
      const finals = [];
      while (traites < e.results.length && e.results[traites].isFinal) finals.push(e.results[traites++][0].transcript);
      provisoire = Array.from(e.results).slice(traites).map(r => r[0].transcript).join(" ").trim();
      surTexte(finals.join(" ").trim(), provisoire);
    };
    reco.onerror = e => {
      if (finie || e.error === "no-speech" || e.error === "aborted") return;   // « end » suit
      message = ERREURS[e.error] || `Erreur de dictée : ${e.error}`;
      finir();
    };
    reco.onend = finir;

    surEtat("attente");
    try { reco.start(); } catch (e) { message = "La dictée n'a pas démarré. Touche Parler."; finir(); return null; }

    // Garde l'écran allumé pendant l'écoute, si le téléphone le permet.
    if (navigator.wakeLock) navigator.wakeLock.request("screen").then(v => { finie ? v.release() : verrou = v; }).catch(() => {});

    return {
      arreter() {
        if (finie || arretVoulu) return;
        arretVoulu = true;
        surEtat("arret");
        minuteur = setTimeout(finir, 2000);   // si Safari n'annonce jamais la fin
        try { reco.stop(); } catch (e) { finir(); }
      },
      couper(raison) { message = raison; finir(); }
    };
  }

  racine.Micro = { ecouter };
})(self);
