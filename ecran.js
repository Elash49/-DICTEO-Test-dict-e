// L'écran de commande : relie la commande, le micro et les boutons.
(function () {
  "use strict";
  const CLE = "commande-en-cours", CLE_ECOUTE = "micro-deja-utilise", CLE_CONNUES = "references-retenues", CLE_THEME = "theme";
  const $ = id => document.getElementById(id);
  const installee = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;   // ouverte depuis l'écran d'accueil
  const calme = () => etat === "repos" || etat === "pause";   // rien n'est en train d'être dicté
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

  let commande = Commande.nouvelle();
  try { commande = Commande.restaurer(localStorage.getItem(CLE)) || commande; } catch (e) {}
  let connues = [];
  try { const c = JSON.parse(localStorage.getItem(CLE_CONNUES)); if (Array.isArray(c)) connues = c.filter(r => /^0\d{3}$/.test(r)); } catch (e) {}
  if (commande.attente) Commande.cloturer(commande, "", connues);   // la page s'était fermée en pleine dictée

  let ecoute = null, etat = "repos", provisoire = "", retiree = null, idFiche = null;
  let aVerifier = false, minuteurInfo = 0, minuteurSilence = 0, dernierMot = 0;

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

  const cherche = () => $("recherche").value.replace(/\D/g, "");
  function viderRecherche() {
    $("recherche").value = "";
    $("recherche").blur();
  }

  const icone = nom => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", `#i-${nom}`);
    svg.append(use);
    return svg;
  };

  let dernierId = Math.max(0, ...commande.lignes.map(l => l.id));   // pour n'animer que les lignes qui arrivent
  function afficherLignes(nouvelles) {
    // Une nouvelle ligne doit se voir : on quitte la recherche, sauf pendant une saisie.
    if (!commande.lignes.length || (nouvelles && document.activeElement !== $("recherche"))) viderRecherche();
    const filtre = cherche();
    const trouvees = commande.lignes.filter(l => l.reference.includes(filtre)).length;
    $("recherche-zone").hidden = !commande.lignes.length;
    $("recherche-effacer").hidden = !$("recherche").value;
    $("recherche-resultat").hidden = !filtre;
    $("recherche-resultat").textContent = trouvees ? `${pluriel(trouvees, "ligne")} avec « ${filtre} »` : `Aucune ligne avec « ${filtre} »`;
    const defile = $("defile"), presDuBas = defile.scrollTop + defile.clientHeight > defile.scrollHeight - 200;
    const controles = Commande.controler(commande);
    const unites = commande.lignes.reduce((s, l) => s + (l.quantite || 0), 0);
    const aVoir = controles.filter(c => c.messages.length).length;

    $("total-lignes").textContent = pluriel(commande.lignes.length, "ligne");
    $("total-unites").textContent = pluriel(unites, "unité");
    $("vide").hidden = commande.lignes.length > 0;
    $("a-corriger").hidden = !aVoir;
    $("a-corriger").textContent = `Voir ${pluriel(aVoir, "ligne")} à vérifier`;
    afficherBoutons();

    $("lignes").replaceChildren(...commande.lignes.map((l, i) => {
      const { bloquant, messages } = controles[i];
      const bouton = document.createElement("button");
      bouton.type = "button";
      bouton.className = `ligne ${bloquant ? "bloquant" : messages.length ? "verifier" : ""}`;
      bouton.onclick = () => ouvrirFiche(l);
      const span = (classe, texte) => Object.assign(document.createElement("span"), { className: classe, textContent: texte });
      const valeurs = span("valeurs", "");
      valeurs.append(span("", l.reference || "?"), span("quantite", l.quantite || "?"));
      bouton.append(valeurs, ...messages.map(m => {
        const detail = span("detail", "");
        detail.append(icone("alerte"), span("", m));
        return detail;
      }));
      const li = document.createElement("li");
      li.append(bouton);
      li.hidden = !l.reference.includes(filtre);
      if (nouvelles && l.id > dernierId) li.className = "neuve";
      return li;
    }));
    dernierId = Math.max(0, ...commande.lignes.map(l => l.id));
    if (nouvelles && presDuBas) defile.scrollTop = defile.scrollHeight;
  }

  function afficherBoutons() {
    const vide = !commande.lignes.length;
    $("annuler").disabled = vide;
    $("nouvelle").disabled = $("preparer").disabled = vide || !calme();
    $("theme").disabled = !calme();
  }

  function afficherMicro() {
    const texte = `${commande.attente} ${provisoire}`.trim();
    $("parler").hidden = !calme();
    $("panneau").hidden = calme();
    $("note-pause").hidden = etat !== "pause";
    $("parler-texte").textContent = etat === "pause" ? "Reprendre" : "Parler";
    $("panneau-titre").textContent = { attente: "Attends…", ecoute: "Je t'écoute", arret: "Je termine…" }[etat] || "";
    // La fin du texte est la plus utile : on coupe le début s'il est trop long.
    $("entendu").textContent = texte.length > 26 ? `…${texte.slice(-25)}` : texte || (etat === "ecoute" ? "Dis « 0240 quantité 6 »" : "");
    $("micro").setAttribute("aria-label", { repos: "Parler", attente: "Attends", ecoute: "Je t'écoute. Toucher pour la pause", arret: "Je termine", pause: "Reprendre" }[etat]);
    $("micro").disabled = etat === "arret";
    afficherBoutons();
  }

  // Les bâtons bougent quand l'iPhone reconnaît des mots. Mesurer le volume demanderait d'ouvrir
  // le micro une deuxième fois, au risque de le rendre muet (voir micro.js).
  const NB_BARRES = 26;
  $("barres").append(...Array.from({ length: NB_BARRES }, () => document.createElement("span")));
  setInterval(() => {
    if ($("panneau").hidden) return;
    const parle = Date.now() - dernierMot < 900;
    [...$("barres").children].forEach((b, i) => {
      b.style.transform = `scaleY(${parle ? 0.15 + 0.85 * Math.random() * Math.sin(Math.PI * (i + 1) / (NB_BARRES + 1)) : 0.1})`;
    });
  }, 130);

  // --- Dictée ------------------------------------------------------------------------

  function parler() {
    informer("");
    let reveil = false;
    try { reveil = !!sessionStorage.getItem(CLE_ECOUTE); sessionStorage.setItem(CLE_ECOUTE, "1"); } catch (e) {}
    aVerifier = true;
    ecoute = Micro.ecouter({
      reveil,
      surEtat(e) {
        if (e === "ecoute" && aVerifier) {
          aVerifier = false;
          minuteurSilence = setTimeout(() => informer(`Je n'entends rien. Si tu parles déjà, ferme complètement ${installee ? "l'appli puis rouvre-la" : "Safari puis rouvre la page"} : tes lignes sont gardées.`), 12000);
        }
        etat = e;
        afficherMicro();
      },
      surTexte(final, enCours) {
        clearTimeout(minuteurSilence);
        provisoire = enCours;
        if (final || enCours) dernierMot = Date.now();
        if (final) {
          const nouvelles = Commande.recevoir(commande, final, connues);
          sauver();
          if (nouvelles.length) { informer(""); afficherLignes(true); }
        }
        afficherMicro();
      },
      surPause(reste) {
        clearTimeout(minuteurSilence);
        Commande.cloturer(commande, reste, connues);
        provisoire = "";
        sauver();
        afficherLignes(true);
        afficherMicro();
      },
      surFin(message, reste) {
        clearTimeout(minuteurSilence);
        Commande.cloturer(commande, reste, connues);
        provisoire = "";
        ecoute = null;
        etat = "repos";
        sauver();
        afficherLignes(true);
        afficherMicro();
        if (message) informer(message);
      }
    });
  }

  // Ne pas recharger la page ici : cela ne réveille pas le micro (voir micro.js).
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden || !ecoute || etat === "pause") return;
    aVerifier = true;
    ecoute.quitter();
    if (ecoute) informer("Tu as quitté la page : la dictée s'est mise en pause.");
  });

  $("micro").onclick = () => {
    if (calme()) { viderRecherche(); afficherLignes(true); }
    if (!ecoute) return parler();
    if (etat !== "pause") return ecoute.pause();
    informer("");
    ecoute.reprendre();
  };

  // --- Corrections -------------------------------------------------------------------

  function ouvrirFiche(ligne) {
    idFiche = ligne ? ligne.id : null;
    $("fiche-titre").textContent = ligne ? "Corriger la ligne" : "Ajouter une ligne";
    const proposee = ligne ? Commande.proposer(ligne.reference) : "";
    $("reference").value = proposee || (ligne ? ligne.reference : "");
    $("fiche-note").hidden = !proposee;
    $("fiche-note").textContent = proposee ? `J'ai entendu ${ligne.reference}. Je propose ${proposee} : vérifie, puis enregistre. Je le retiendrai pour la prochaine fois.` : "";
    $("quantite").value = ligne && ligne.quantite ? ligne.quantite : "";
    $("erreur").textContent = "";
    $("supprimer").hidden = !ligne;
    $("fiche").showModal();
    afficherTheme();
  }

  $("fiche").querySelector("form").onsubmit = e => {
    e.preventDefault();
    const reference = $("reference").value.replace(/\s/g, ""), quantite = $("quantite").value.trim();
    if (!/^\d{4}$/.test(reference)) { $("erreur").textContent = "La référence doit avoir exactement 4 chiffres."; $("reference").focus(); return; }
    if (!/^\d+$/.test(quantite) || Number(quantite) < 1) { $("erreur").textContent = "Indique une quantité d'au moins 1."; $("quantite").focus(); return; }
    const ajout = idFiche === null;
    informer("");
    if (ajout) Commande.ajouter(commande, { reference, quantite: Number(quantite) });
    else {
      const avant = commande.lignes.find(l => l.id === idFiche).reference;
      Commande.modifier(commande, idFiche, reference, Number(quantite));
      apprendre(avant, reference);
    }
    sauver();
    afficherLignes(ajout);
    $("fiche").close();
  };

  function apprendre(avant, apres) {
    const nouvelles = Commande.retenir(connues, avant, apres);
    if (nouvelles === connues || nouvelles.join() === connues.join()) return;
    const retenue = nouvelles.length > connues.length;
    connues = nouvelles;
    let gardee = true;
    try { localStorage.setItem(CLE_CONNUES, JSON.stringify(connues)); } catch (e) { gardee = false; }
    const autres = Commande.completer(commande, connues);
    if (!retenue) informer(`${avant} n'est plus retenue : je redemanderai pour « ${avant.slice(1)} ».`);
    else if (gardee) informer(`C'est retenu : « ${avant} » donnera ${apres}.${autres ? ` ${autres > 1 ? `${autres} autres lignes complétées` : "1 autre ligne complétée"}.` : ""}`);
  }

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
  $("clavier").onclick = () => ouvrirFiche(null);
  $("annuler").onclick = () => retirer(commande.lignes[commande.lignes.length - 1].id);
  $("retablir").onclick = () => {
    if (retiree) Commande.retablir(commande, retiree);
    informer("");
    sauver();
    afficherLignes();
  };
  $("recherche").oninput = () => { afficherLignes(); $("defile").scrollTop = 0; };
  $("recherche-effacer").onclick = () => { viderRecherche(); afficherLignes(); };
  const montrerPremiere = () => {
    viderRecherche();
    afficherLignes();
    const premiere = document.querySelector(".ligne.bloquant") || document.querySelector(".ligne.verifier");
    if (premiere) { premiere.scrollIntoView({ block: "center" }); premiere.focus({ preventScroll: true }); }
  };
  $("a-corriger").onclick = montrerPremiere;
  $("nouvelle").onclick = () => {
    if (!confirm(`Effacer les ${pluriel(commande.lignes.length, "ligne")} et commencer une nouvelle commande ?`)) return;
    commande = Commande.nouvelle();
    informer("");
    sauver();
    afficherLignes();
    afficherMicro();
  };

  // --- Fichier Excel -----------------------------------------------------------------

  let contenu = null, fichier = null, adresse = "";
  // Le nom du magasin est tapé par l'utilisatrice, et reste sur le téléphone et dans le fichier.
  function nommer() {
    fichier = new File([contenu], Export.nomFichier($("magasin").value, new Date()), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    if (adresse) URL.revokeObjectURL(adresse);
    adresse = URL.createObjectURL(fichier);
    $("telecharger").href = adresse;
    $("telecharger").download = $("fichier-nom").textContent = fichier.name;
  }
  function magasinIndique() {
    if ($("magasin").value.trim()) return true;
    $("magasin-erreur").textContent = "Indique d'abord le nom du magasin.";
    $("magasin").focus();
    return false;
  }
  $("magasin").oninput = () => {
    commande.magasin = $("magasin").value;
    $("magasin-erreur").textContent = "";
    sauver();
    nommer();
  };
  $("magasin").onkeydown = e => { if (e.key === "Enter") $("magasin").blur(); };
  $("telecharger").onclick = e => { if (!magasinIndique()) e.preventDefault(); };
  $("preparer").onclick = () => {
    viderRecherche();
    afficherLignes();
    const controles = Commande.controler(commande);
    const incompletes = controles.filter(c => c.bloquant).length;
    if (incompletes) {
      informer(`${pluriel(incompletes, "ligne")} à corriger ou à supprimer avant de créer le fichier.`);
      return montrerPremiere();
    }
    informer("");
    try {
      contenu = Export.creerExcel(commande);
      $("magasin").value = commande.magasin || "";
      $("magasin-erreur").textContent = "";
      nommer();
    } catch (e) { return informer("Le fichier Excel n'a pas pu être créé. Tes lignes sont gardées."); }
    $("partager").hidden = !(navigator.canShare && navigator.canShare({ files: [fichier] }));
    // Dans l'appli installée, il n'y a pas de bouton retour si le téléchargement ouvre un aperçu.
    $("telecharger").hidden = installee && !$("partager").hidden;

    const aVoir = controles.filter(c => c.messages.length).length;
    $("fichier-resume").textContent = `${$("total-lignes").textContent}, ${$("total-unites").textContent}`;
    $("contenu").open = false;
    $("fichier-alerte").textContent = aVoir ? `Attention : ${pluriel(aVoir, "ligne")} encore à vérifier.` : "";
    $("apercu-lignes").replaceChildren(...commande.lignes.map(l => {
      const tr = document.createElement("tr");
      tr.insertCell().textContent = l.reference;
      tr.insertCell().textContent = l.quantite;
      return tr;
    }));
    $("fichier").showModal();
    afficherTheme();
    $(commande.magasin ? "fichier-titre" : "magasin").focus();
    $("fichier").scrollTop = $("apercu").scrollTop = 0;
  };
  $("partager").onclick = () => {
    if (!magasinIndique()) return;
    // « title » peut préremplir l'objet du mail, selon l'appli de mail.
    navigator.share({ files: [fichier], title: `Commande ${$("magasin").value.trim()}` }).catch(e => {
      if (e.name !== "AbortError") $("fichier-alerte").textContent = `Le partage n'a pas marché. ${installee ? "Réessaie." : "Essaie Télécharger."}`;
    });
  };
  $("fichier-fermer").onclick = () => $("fichier").close();

  // --- Thème -------------------------------------------------------------------------

  const clair = () => document.documentElement.dataset.theme === "clair";
  function afficherTheme() {
    $("theme").setAttribute("aria-label", clair() ? "Passer au thème sombre" : "Passer au thème clair");
    // Couleur de la barre de l'heure : la même que le haut de l'écran, assombrie quand une fenêtre est ouverte.
    const ouverte = $("fiche").open || $("fichier").open;
    document.querySelector("meta[name=theme-color]").content = clair() ? (ouverte ? "#344d5e" : "#8fcdf5") : (ouverte ? "#0f334f" : "#2583c9");
  }
  $("theme").onclick = () => {
    const nouveau = clair() ? "sombre" : "clair";
    Eclipse.jouer(nouveau === "sombre", () => {
      document.documentElement.classList.add("bascule");   // couleurs en fondu, le temps du changement
      setTimeout(() => document.documentElement.classList.remove("bascule"), 1000);
      document.documentElement.dataset.theme = nouveau;
      try { localStorage.setItem(CLE_THEME, nouveau); } catch (e) {}
      afficherTheme();
    });
  };
  $("fiche").onclose = $("fichier").onclose = afficherTheme;

  // --- Démarrage ---------------------------------------------------------------------

  afficherLignes();
  afficherMicro();
  afficherTheme();
  Eclipse.installer($("theme"), !clair());
})();
