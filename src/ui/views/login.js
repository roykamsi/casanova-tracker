import { signIn } from '../../data/auth.js';
import { fromTemplate, ref } from '../dom.js';

/** @type {import('../router.js').View} */
export function loginView(root) {
  const view = fromTemplate('tpl-login');
  const form = ref(view, 'form', HTMLFormElement);
  const email = ref(view, 'email', HTMLInputElement);
  const password = ref(view, 'password', HTMLInputElement);
  const error = ref(view, 'error', HTMLElement);
  const submit = ref(view, 'submit', HTMLButtonElement);

  const state = { loading: false, error: '' };

  function render() {
    submit.disabled = state.loading;
    submit.textContent = state.loading ? 'Accesso…' : 'Entra';
    error.textContent = state.error;
    error.hidden = !state.error;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    state.loading = true;
    state.error = '';
    render();
    try {
      await signIn(email.value.trim(), password.value);
      // Se va bene, main.js riceve la nuova sessione e mostra la home.
    } catch (e) {
      state.error = e instanceof Error ? e.message : String(e);
      password.select();
    } finally {
      state.loading = false;
      render();
    }
  });

  render();
  root.append(view);
}
