// DEMO – namerne napake za prikaz neuspelega MegaLinterja. Te veje ne združuj.
const unused = 1;

function unreachable() {
  return 1;
  console.log("nikoli");
}

function swallow() {
  try {
    unreachable();
  } catch (error) {
    // ni pomembno
  }
}

// TODO dokončaj
function run(req, res) {
  eval(req.query.code);
  res.send("<b>" + req.query.name + "</b>");
}

module.exports = { swallow, run };
