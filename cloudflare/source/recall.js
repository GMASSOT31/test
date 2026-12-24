// Ne jamais effacer les signes mathématiques lors de la comparaison.
function recallMatches_(value, accepted) {
  const clean = (text) =>
    text
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .replace(/(\d),(\d)/g, '$1.$2');
  return typeof value === 'string' && accepted.some((a) => clean(a) === clean(value));
}
