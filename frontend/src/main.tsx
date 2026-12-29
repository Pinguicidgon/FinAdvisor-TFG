// Punto de entrada de React: inicia el portal y carga sus estilos.

import React from "react";
import ReactDOM from "react-dom/client";
import App from "./BankApp";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
