/**
 * Clona il contenuto di un <template id="…"> di index.html.
 * @param {string} id
 */
export function fromTemplate(id) {
  const tpl = document.getElementById(id);
  if (!(tpl instanceof HTMLTemplateElement)) throw new Error(`Template mancante: #${id}`);
  return /** @type {DocumentFragment} */ (tpl.content.cloneNode(true));
}

/**
 * Restituisce l'elemento con data-ref="name" dentro root, già col tipo giusto
 * (così l'IntelliSense sa che è, ad esempio, un HTMLInputElement).
 * @template {Element} T
 * @param {ParentNode} root
 * @param {string} name
 * @param {new (...args: any[]) => T} type
 * @returns {T}
 */
export function ref(root, name, type) {
  const el = root.querySelector(`[data-ref="${name}"]`);
  if (!(el instanceof type)) throw new Error(`[data-ref="${name}"] mancante o non è un ${type.name}`);
  return el;
}

/**
 * Apre un <dialog> di conferma e risolve true se si sceglie il pulsante con value="ok".
 * Il dialog deve contenere un <form method="dialog">.
 * @param {HTMLDialogElement} dialog
 * @returns {Promise<boolean>}
 */
export function conferma(dialog) {
  return new Promise((resolve) => {
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
    dialog.showModal();
  });
}

/**
 * Pulsante che agisce solo al secondo tocco: il primo cambia il testo in "Conferma".
 * @param {HTMLButtonElement} btn
 * @param {() => void} fn
 * @returns {() => void} rimette il pulsante com'era (es. quando si chiude il dialog)
 */
export function doppioTocco(btn, fn) {
  const testo = btn.textContent;
  let armato = false;
  const disarma = () => {
    armato = false;
    btn.textContent = testo;
  };
  btn.addEventListener('click', () => {
    if (armato) {
      disarma();
      fn();
    } else {
      armato = true;
      btn.textContent = 'Conferma';
    }
  });
  return disarma;
}
