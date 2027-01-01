const { verifyToken } = require("../auth");

async function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Za dostop je potrebna prijava."
      });
    }

    const token = authHeader.split(" ")[1];
    const payload = await verifyToken(token);

    req.user = {
      id: payload.sub,
      email: payload.email,
      firstName: payload.firstName,
      lastName: payload.lastName,
      name: payload.name,
      roles: payload.role ? [payload.role] : []
    };

    next();
  } catch (error) {
    console.error("Napaka pri preverjanju JWT:", error.message);

    return res.status(401).json({
      message: "Neveljaven ali potekel prijavni žeton."
    });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || !req.user.roles.includes(role)) {
      return res.status(403).json({
        message: "Za dostop nimate ustreznih pravic."
      });
    }

    next();
  };
}

module.exports = {
  authenticateToken,
  requireRole
};
