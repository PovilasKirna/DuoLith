/** "šy-KREP-šis", with the louder one in capitals. The API reads it the same way. */
module.exports = (text) => {
  const parts = text.normalize('NFC').split('-');
  return {
    parts: parts.map((part) => part.toLowerCase()),
    louder: parts.findIndex((part) => part === part.toUpperCase()),
  };
};
