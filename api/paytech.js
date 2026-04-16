export default async function handler(req, res) {
  // CORS + JSON
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With"
  );
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  // Pré-vérification CORS
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // On accepte uniquement POST
  if (req.method !== "POST") {
    return res.status(405).json({
      success: -1,
      message: "Méthode non autorisée",
    });
  }

  try {
    // Récupération des données
    let data = req.body;

    if (typeof data === "string") {
      try {
        data = JSON.parse(data);
      } catch {
        data = {};
      }
    }

    if (!data || typeof data !== "object") {
      data = {};
    }

    // Vérification des champs
    if (!data.item_price) {
      return res.status(400).json({
        success: -1,
        message: "Données manquantes : item_price est requis.",
      });
    }

    const itemPrice = parseInt(data.item_price, 10);
    const itemName = data.item_name || "Transfert FlashTransfert";
    const paymentMethod = data.payment_method || "";
    const refCommand = data.ref_command || `FT-${Date.now()}`;

    if (itemPrice < 100) {
      return res.status(400).json({
        success: -1,
        message: "Le montant doit être supérieur ou égal à 100 FCFA",
      });
    }

    // Variables d’environnement Vercel
    const API_KEY = process.env.PAYTECH_API_KEY;
    const API_SECRET = process.env.PAYTECH_API_SECRET;
    const PAYTECH_ENV = process.env.PAYTECH_ENV || "prod";
    const SUCCESS_URL =
      process.env.APP_SUCCESS_URL || "https://flashtransfert.kesug.com/";
    const CANCEL_URL =
      process.env.APP_CANCEL_URL || "https://flashtransfert.kesug.com/";

    if (!API_KEY || !API_SECRET) {
      return res.status(500).json({
        success: -1,
        message: "Clés PayTech manquantes dans les variables d’environnement.",
      });
    }

    // Payload envoyé à PayTech
    const postfields = {
      item_name: itemName,
      item_price: itemPrice,
      currency: "XOF",
      ref_command: refCommand,
      command_name: "Paiement via FlashTransfert",
      env: PAYTECH_ENV,
      success_url: SUCCESS_URL,
      cancel_url: CANCEL_URL,
      payment_method: paymentMethod,
    };

    // Appel PayTech
    const paytechResponse = await fetch(
      "https://paytech.sn/api/payment/request-payment",
      {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          API_KEY: API_KEY,
          API_SECRET: API_SECRET,
        },
        body: JSON.stringify(postfields),
      }
    );

    const responseText = await paytechResponse.text();

    let result;
    try {
      result = JSON.parse(responseText);
    } catch {
      return res.status(502).json({
        success: -1,
        message: "PayTech a renvoyé une réponse invalide (HTML ou texte).",
        raw: responseText.slice(0, 300),
      });
    }

    if (!paytechResponse.ok) {
      return res.status(paytechResponse.status).json({
        success: -1,
        message: result.message || "Erreur PayTech",
        raw: result,
      });
    }

    if (result.redirect_url) {
      return res.status(200).json({
        success: 1,
        redirect_url: result.redirect_url,
      });
    }

    return res.status(200).json({
      success: -1,
      message:
        result.message ||
        "Erreur PayTech : Vérifiez vos clés ou votre mode prod/test",
      raw: result,
    });
  } catch (error) {
    console.error("Erreur proxy PayTech:", error);
    return res.status(500).json({
      success: -1,
      message: error.message || "Erreur serveur proxy",
    });
  }
}