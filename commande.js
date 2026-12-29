// La commande en cours : lignes, texte en attente, corrections. Aucun affichage ici.
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const { lireDictee, ALERTES } = enNode ? require("./lecture.js") : racine.Lecture;

  // attente : texte final déjà reçu, mais dont la dernière ligne n'a pas encore sa quantité.
  const nouvelle = () => ({ lignes: [], attente: "", prochainId: 1, magasin: "" });

  function ajouter(commande, { reference, quantite, notes = [], validee = false }) {
    const ligne = { id: commande.prochainId++, reference, quantite, notes, validee };
    commande.lignes.push(ligne);
    return ligne;
  }

  function verser(commande, lues) {
    commande.attente = "";
    return lues.map(l => ajouter(commande, {
      reference: l.reference, quantite: l.quantite,
      notes: l.alertes.filter(a => a.code === ALERTES.VERIFIER).map(a => a.message)
    }));
  }

  // Reçoit un morceau de texte final. L'iPhone peut couper une ligne en deux
  // (« 02 40 » puis « quantité six ») : on attend alors la suite avant de l'ajouter.
  function recevoir(commande, texte, connues) {
    commande.attente = `${commande.attente} ${texte}`.trim();
    const lues = lireDictee(commande.attente, connues);
    const derniere = lues[lues.length - 1];
    if (derniere && (derniere.quantite === null || derniere.quantite >= 1000)) return [];
    return verser(commande, lues);
  }

  // Fin de l'écoute : ce qui attendait devient des lignes, même incomplètes.
  // « provisoire » est le texte que l'iPhone n'avait pas encore confirmé.
  function cloturer(commande, provisoire = "", connues) {
    const ajoutees = verser(commande, lireDictee(`${commande.attente} ${provisoire}`, connues));
    if (provisoire && ajoutees.length) ajoutees[ajoutees.length - 1].notes.push("Dictée coupée pendant cette ligne");
    return ajoutees;
  }

  function modifier(commande, id, reference, quantite) {
    const ligne = commande.lignes.find(l => l.id === id);
    if (ligne) Object.assign(ligne, { reference, quantite, notes: [], validee: true });
    return ligne;
  }

  // Rend de quoi remettre la ligne à sa place.
  function supprimer(commande, id) {
    const position = commande.lignes.findIndex(l => l.id === id);
    return position < 0 ? null : { position, ligne: commande.lignes.splice(position, 1)[0] };
  }
  const retablir = (commande, { position, ligne }) => commande.lignes.splice(position, 0, ligne);

  // « 240 » : le 0 du début n'a sans doute pas été dit. On le propose, sans jamais l'ajouter tout seul.
  const proposer = reference => /^\d{3}$/.test(reference) ? `0${reference}` : "";

  // Après une correction, rend la nouvelle liste des références à compléter toutes seules :
  // 240 corrigé en 0240 est retenu ; une référence retenue puis corrigée est oubliée.
  function retenir(connues, avant, apres) {
    if (avant === apres) return connues;
    if (proposer(avant) === apres) return connues.includes(apres) ? connues : [...connues, apres];
    return connues.filter(r => r !== avant);
  }

  // Complète les lignes déjà dictées ; rend leur nombre.
  function completer(commande, connues) {
    const lignes = commande.lignes.filter(l => connues.includes(proposer(l.reference)));
    lignes.forEach(l => { l.reference = proposer(l.reference); });
    return lignes.length;
  }

  // Alertes de toutes les lignes, dans l'ordre : [{ bloquant, messages }]
  function controler(commande) {
    const vues = new Set();
    return commande.lignes.map(l => {
      const referenceOk = /^\d{4}$/.test(l.reference);
      const quantiteOk = Number.isInteger(l.quantite) && l.quantite > 0;
      const messages = [];
      if (!referenceOk) {
        const proposee = proposer(l.reference);
        messages.push(proposee ? `Référence incomplète. Est-ce ${proposee} ? Touche pour vérifier` : "Référence incomplète : il faut 4 chiffres");
      }
      if (!quantiteOk) messages.push("Quantité manquante");
      messages.push(...l.notes);
      if (referenceOk && vues.has(l.reference) && !l.validee) messages.push("Référence déjà dictée");
      if (referenceOk) vues.add(l.reference);
      return { bloquant: !referenceOk || !quantiteOk, messages };
    });
  }

  // Relit une commande sauvegardée ; rend null si le contenu n'est pas utilisable.
  function restaurer(json) {
    try {
      const c = JSON.parse(json);
      const ok = c && Array.isArray(c.lignes) && typeof c.attente === "string" && Number.isInteger(c.prochainId)
        && c.lignes.every(l => typeof l.reference === "string" && Array.isArray(l.notes));
      return ok ? c : null;
    } catch (e) { return null; }
  }

  const api = { nouvelle, ajouter, recevoir, cloturer, modifier, supprimer, retablir, controler, proposer, retenir, completer, restaurer };
  if (enNode) module.exports = api;
  else racine.Commande = api;
})(typeof self !== "undefined" ? self : this);
