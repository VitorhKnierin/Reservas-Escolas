import { signInWithPopup } from 'firebase/auth'
import { auth, provider } from '../app/firebase'


export default function Login() {
async function login() {
const res = await signInWithPopup(auth, provider)
localStorage.setItem('auth', res.user.uid)
window.location.href = '/'
}
return (
<div style={{ padding: 24 }}>
<h1>Entrar</h1>
<button onClick={login}>Entrar com Google</button>
</div>
)
}