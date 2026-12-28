// L'écran de commande : relie la commande, le micro et les boutons.
(function () {
  "use strict";
  const CLE = "commande-en-cours", CLE_MESSAGE = "message-apres-rechargement";
  const $ = id => document.getElementById(id);
  const calme = () => etat === "repos" || etat === "pause";   // rien n'est en train d'être dicté
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

  let commande = Commande.nouvelle();
  try { commande = Commande.restaurer(localStorage.getItem(CLE)) || commande; } catch (e) {}
  if (commande.attente) Commande.cloturer(commande);   // la page s'était fermée en pleine dictée

  let ecoute = null, etat = "repos", provisoire = "", retiree = null, idFiche = null;
  let rechargerPlusTard = false, minuteurInfo = 0, minuteurSilence = 0;

  function sauver() {
    try { localStorage.setItem(CLE, JSON.stringify(commande)); return true; }
    catch (e) { informer("Attention : la commande ne peut pas être sauvegardée sur ce téléphone."); return false; }
  }

  // --- Affichage ---------------------------------------------------------------------

  function informer(texte, annulable) {
    clearTimeout(minuteurInfo);
    $("info").hidden = !texte;
    $("info-texte").textContent = texte;
    $("retablir").hidden = !annulable;
    if (!annulable) retiree = null;
    if (texte && annulable) minuteurInfo = setTimeout(() => informer(""), 8000);
  }

  function afficherLignes(nouvelles) {
    const presDuBas = innerHeight + scrollY > document.documentElement.scrollHeight - 200;
    const controles = Commande.controler(commande);
    const unites = commande.lignes.reduce((s, l) => s + (l.quantite || 0), 0);
    const aVoir = controles.filter(c => c.messages.length).length;

    $("total").textContent = `${pluriel(commande.lignes.length, "ligne")}, ${pluriel(unites, "unité")}`;
    $("vide").hidden = commande.lignes.length > 0;
    $("a-corriger").hidden = !aVoir;
    $("a-corriger").textContent = `Voir ${pluriel(aVoir, "ligne")} à vérifier`;
    $("annuler").disabled = !commande.lignes.length;
    $("nouvelle").disabled = !commande.lignes.length || !calme();

    $("lignes").replaceChildren(...commande.lignes.map((l, i) => {
      const { bloquant, messages } = controles[i];
      const bouton = document.createElement("button");
      bouton.type = "button";
      bouton.className = `ligne ${bloquant ? "bloquant" : messages.length ? "verifier" : ""}`;
      bouton.onclick = () => ouvrirFiche(l);
      const span = (classe, texte) => Object.assign(document.createElement("span"), { className: classe, textContent: texte });
      const valeurs = span("valeurs", "");
      valeurs.append(span("", l.reference || "?"), span("", `× ${l.quantite || "?"}`));
      bouton.append(valeurs, ...messages.map(m => span("detail", m)));
      const li = document.createElement("li");
      li.append(bouton);
      return li;
    }));
    if (nouvelles && presDuBas) scrollTo(0, document.documentElement.scrollHeight);
  }

  function afficherMicro() {
    $("micro").textContent = { repos: "Parler", attente: "Attends…", ecoute: "Je t'écoute. Toucher pour la pause", arret: "Je termine…", pause: "Reprendre" }[etat];
    $("micro").className = `principal ${etat === "ecoute" ? "ecoute" : calme() ? "" : "attente"}`;
    $("micro").disabled = etat === "arret";
    $("nouvelle").disabled = !commande.lignes.length || !calme();
    const texte = `${commande.attente} ${provisoire}`.trim();
    $("entendu").hidden = etat === "repos";
    $("entendu").textContent = etat === "pause" ? "En pause : ce que tu dis n'est pas noté." : texte || (etat === "ecoute" ? "Référence, « quantité », nombre" : "");
  }

  // --- Dictée ------------------------------------------------------------------------

  function parler() {
    informer("");
    ecoute = Micro.ecouter({
      surEtat(e) {
        if (e === "ecoute" && etat === "attente") {
          minuteurSilence = setTimeout(() => informer("Je n'entends rien. Si tu parles déjà, recharge la page dans Safari : tes lignes sont gardées."), 12000);
        }
        etat = e;
        afficherMicro();
      },
      surTexte(final, enCours) {
        clearTimeout(minuteurSilence);
        provisoire = enCours;
        if (final) {
          const nouvelles = Commande.recevoir(commande, final);
          sauver();
          if (nouvelles.length) { informer(""); afficherLignes(true); }
        }
        afficherMicro();
      },
      surPause(reste) {
        clearTimeout(minuteurSilence);
        Commande.cloturer(commande, reste);
        provisoire = "";
        sauver();
        afficherLignes(true);
        afficherMicro();
      },
      surFin(message, reste) {
        clearTimeout(minuteurSilence);
        Commande.cloturer(commande, reste);
        provisoire = "";
        ecoute = null;
        etat = "repos";
        const sauvee = sauver();
        afficherLignes(true);
        afficherMicro();
        if (message) informer(message);
        if (sauvee) recharger(message);
      }
    });
  }

  // Après une vraie coupure (appel, Safari quitté), seule une page neuve peut réveiller le micro.
  function recharger(message) {
    if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) return;
    try { sessionStorage.setItem(CLE_MESSAGE, message || ""); } catch (e) {}
    rechargerPlusTard = true;
    setTimeout(rechargerSiPossible, 1000);   // laisse l'iPhone libérer le micro
  }
  function rechargerSiPossible() {
    // Ni pendant une correction, ni page masquée, ni sans réseau (la page ne reviendrait pas).
    if (rechargerPlusTard && !$("fiche").open && !document.hidden && navigator.onLine) location.replace(`${location.pathname}?r=${Date.now()}`);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && ecoute) ecoute.couper("Le micro s'est arrêté car tu as quitté la page. Touche Parler pour continuer.");
    rechargerSiPossible();
  });
  addEventListener("online", rechargerSiPossible);

  $("micro").onclick = () => {
    if (ecoute) return etat === "pause" ? ecoute.reprendre() : ecoute.pause();
    if (rechargerPlusTard) {
      if (!navigator.onLine) return informer("Pas de réseau : utilise la saisie au clavier en attendant.");
      return rechargerSiPossible();
    }
    parler();
  };

  // --- Corrections -------------------------------------------------------------------

  function ouvrirFiche(ligne) {
    idFiche = ligne ? ligne.id : null;
    $("fiche-titre").textContent = ligne ? "Corriger la ligne" : "Ajouter une ligne";
    $("reference").value = ligne ? ligne.reference : "";
    $("quantite").value = ligne && ligne.quantite ? ligne.quantite : "";
    $("erreur").textContent = "";
    $("supprimer").hidden = !ligne;
    $("fiche").showModal();
  }

  $("fiche").querySelector("form").onsubmit = e => {
    e.preventDefault();
    const reference = $("reference").value.replace(/\s/g, ""), quantite = $("quantite").value.trim();
    if (!/^\d{4}$/.test(reference)) { $("erreur").textContent = "La référence doit avoir exactement 4 chiffres."; $("reference").focus(); return; }
    if (!/^\d+$/.test(quantite) || Number(quantite) < 1) { $("erreur").textContent = "Indique une quantité d'au moins 1."; $("quantite").focus(); return; }
    const ajout = idFiche === null;
    if (ajout) Commande.ajouter(commande, { reference, quantite: Number(quantite) });
    else Commande.modifier(commande, idFiche, reference, Number(quantite));
    informer("");
    sauver();
    afficherLignes(ajout);
    $("fiche").close();
  };

  function retirer(id) {
    const r = Commande.supprimer(commande, id);
    if (!r) return;
    sauver();
    afficherLignes();
    informer(`Ligne ${r.ligne.reference || "sans référence"} supprimée`, true);
    retiree = r;
  }
  $("supprimer").onclick = () => { retirer(idFiche); $("fiche").close(); };
  $("fermer").onclick = () => $("fiche").close();
  $("fiche").onclose = rechargerSiPossible;
  $("clavier").onclick = () => ouvrirFiche(null);
  $("annuler").onclick = () => retirer(commande.lignes[commande.lignes.length - 1].id);
  $("retablir").onclick = () => {
    if (retiree) Commande.retablir(commande, retiree);
    informer("");
    sauver();
    afficherLignes();
  };
  $("a-corriger").onclick = () => {
    const premiere = document.querySelector(".ligne.bloquant") || document.querySelector(".ligne.verifier");
    if (premiere) { premiere.scrollIntoView({ block: "center" }); premiere.focus({ preventScroll: true }); }
  };
  $("nouvelle").onclick = () => {
    if (!confirm(`Effacer les ${pluriel(commande.lignes.length, "ligne")} et commencer une nouvelle commande ?`)) return;
    commande = Commande.nouvelle();
    informer("");
    sauver();
    afficherLignes();
    afficherMicro();
  };

  // --- Démarrage ---------------------------------------------------------------------

  afficherLignes();
  afficherMicro();
  try {
    const message = sessionStorage.getItem(CLE_MESSAGE);
    if (message !== null) { sessionStorage.removeItem(CLE_MESSAGE); scrollTo(0, document.documentElement.scrollHeight); }
    if (message) informer(message);
  } catch (e) {}
})();
