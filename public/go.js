// Lien de partage d'un produit (bayyinapp.com/?p=code) : la page du verdict, sans passer par l'accueil.
(function () {
  var p = new URLSearchParams(location.search).get("p");
  if (p && /^\d{6,14}$/.test(p)) location.replace("p.html?p=" + p);
})();
