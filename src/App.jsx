import { useEffect, useMemo, useState } from 'react'
import { isConfigured, supabase } from './supabase'
import './App.css'

const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' })
const noticeGuest = 'Accede para crear pedido o añadir productos al carrito.'

export default function App() {
  const [session, setSession] = useState(null)
  const [guest, setGuest] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (nextSession) setGuest(false)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  if (!isConfigured) return <ConfigRequired />
  if (!session && !guest) {
    return <AuthPage notice={notice} onNoticeShown={() => setNotice('')} onGuest={() => setGuest(true)} />
  }
  return <FarmaVida session={session} onAccess={(message = noticeGuest) => { setGuest(false); setNotice(message) }} />
}

function ConfigRequired() {
  return <main className="center"><section className="card"><h1>FarmaVida Web</h1><p>Falta configurar Supabase.</p><p className="muted">Copia <code>.env.example</code> como <code>.env</code> y define las variables VITE.</p></section></main>
}

function AuthPage({ onGuest, notice, onNoticeShown }) {
  const [login, setLogin] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (notice) { setError(notice); onNoticeShown() }
  }, [notice, onNoticeShown])

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Ingresa un correo válido.')
    if (password.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.')
    if (!login && !name.trim()) return setError('Ingresa tu nombre.')
    setBusy(true)
    const result = login
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim() } } })
    setBusy(false)
    if (result.error) setError(result.error.message)
    else if (!login && !result.data.session) setError('Cuenta creada. Desactiva Confirm email en Supabase para acceder de inmediato.')
  }

  return <main className="center"><section className="card auth-card">
    <h1>FarmaVida</h1><p>{login ? 'Accede para comprar, ver pedidos y usar soporte.' : 'Crea tu cuenta de cliente.'}</p>
    <form onSubmit={submit}>
      {!login && <label>Nombre<input value={name} maxLength="80" onChange={e => setName(e.target.value)} /></label>}
      <label>Correo<input value={email} type="email" onChange={e => setEmail(e.target.value)} /></label>
      <label>Contraseña<input value={password} type="password" minLength="8" onChange={e => setPassword(e.target.value)} /></label>
      {error && <p className="alert">{error}</p>}
      <button disabled={busy}>{busy ? 'Procesando…' : login ? 'Iniciar sesión' : 'Crear cuenta'}</button>
    </form>
    <button className="link" onClick={() => { setLogin(!login); setError('') }}>{login ? 'Crear cuenta' : 'Ya tengo cuenta'}</button>
    <hr/><button className="secondary" onClick={onGuest}>Continuar como invitado</button>
    <p className="muted small">Como invitado solo puedes consultar el catálogo.</p>
  </section></main>
}

function FarmaVida({ session, onAccess }) {
  const [profile, setProfile] = useState(null)
  const [products, setProducts] = useState([])
  const [cart, setCart] = useState([])
  const [tab, setTab] = useState('catalog')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const signedIn = Boolean(session)
  const admin = profile?.role === 'admin'

  async function load() {
    setLoading(true)
    setMessage('')
    try {
      if (session) {
        const { data: nextProfile, error } = await supabase.from('fv_profiles').select('role,active,display_name').eq('id', session.user.id).single()
        if (error) throw error
        if (!nextProfile.active) {
          await supabase.auth.signOut()
          onAccess('Tu cuenta está desactivada. Contacta al administrador.')
          return
        }
        setProfile(nextProfile)
      } else setProfile(null)
      const { data, error } = await supabase.from('fv_products').select('id,name,description,price,stock,active,fv_categories(name)').eq('active', true).order('name')
      if (error) throw error
      setProducts(data || [])
    } catch (error) { setMessage(error.message || 'No fue posible cargar el catálogo.') }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [session])
  const count = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart])

  function addToCart(product, quantity) {
    if (!signedIn) return onAccess()
    const existing = cart.find(item => item.id === product.id)
    const current = existing?.quantity || 0
    if (!Number.isInteger(quantity) || quantity < 1 || current + quantity > product.stock) return setMessage('La cantidad supera las existencias disponibles.')
    setCart(existing ? cart.map(item => item.id === product.id ? { ...item, quantity: current + quantity } : item) : [...cart, { ...product, quantity }])
    setMessage(`${product.name} se añadió al carrito.`)
  }

  async function checkout() {
    if (!signedIn) return onAccess()
    if (!cart.length) return
    const { data, error } = await supabase.rpc('fv_create_order', { p_items: cart.map(item => ({ product_id: item.id, quantity: item.quantity })) })
    if (error) return setMessage(error.message)
    setCart([]); await load(); setTab('orders')
    setMessage(`Pedido confirmado. Código de recolección: ${data?.[0]?.pickup_code ?? ''}`)
  }

  async function logout() { await supabase.auth.signOut() }
  const needsAccess = () => onAccess('Accede para consultar esta sección.')

  return <div className="app-shell">
    <header><div><b>FarmaVida</b>{profile && <span className="role">{admin ? 'Administrador' : 'Cliente'}</span>}</div><div className="header-actions"><button className="icon" onClick={load}>↻</button>{signedIn ? <button className="secondary" onClick={logout}>Cerrar sesión</button> : <button className="secondary" onClick={needsAccess}>Acceder</button>}</div></header>
    {message && <div className="toast" onClick={() => setMessage('')}>{message}</div>}
    <main className="content">
      {tab === 'catalog' && <Catalog loading={loading} products={products} signedIn={signedIn} onAdd={addToCart} />}
      {tab === 'cart' && <Cart cart={cart} onRemove={id => setCart(cart.map(item => item.id === id ? { ...item, quantity: item.quantity - 1 } : item).filter(item => item.quantity > 0))} onCheckout={checkout} signedIn={signedIn} />}
      {tab === 'orders' && (signedIn ? <Orders admin={admin} /> : <AccessCard onAccess={needsAccess} />)}
      {tab === 'support' && (signedIn ? <Support admin={admin} /> : <AccessCard onAccess={needsAccess} />)}
      {tab === 'admin' && admin && <Admin onChanged={load} />}
    </main>
    <nav>
      <button className={tab === 'catalog' ? 'selected' : ''} onClick={() => setTab('catalog')}>Catálogo</button>
      <button className={tab === 'cart' ? 'selected' : ''} onClick={() => setTab('cart')}>Carrito {count ? `(${count})` : ''}</button>
      <button className={tab === 'orders' ? 'selected' : ''} onClick={() => setTab('orders')}>Pedidos</button>
      <button className={tab === 'support' ? 'selected' : ''} onClick={() => setTab('support')}>Soporte</button>
      {admin && <button className={tab === 'admin' ? 'selected' : ''} onClick={() => setTab('admin')}>Admin</button>}
    </nav>
  </div>
}

function Catalog({ loading, products, signedIn, onAdd }) {
  const [selected, setSelected] = useState(null)
  const [quantity, setQuantity] = useState(1)
  function open(product) { setSelected(product); setQuantity(1) }
  return <section><h2>Catálogo</h2>{loading ? <p>Cargando…</p> : <div className="grid">{products.map(product => <article className="product" key={product.id}><span className="pill">{product.fv_categories?.name || 'Sin categoría'}</span><h3>{product.name}</h3><p>{product.description}</p><p><b>{currency.format(product.price)}</b> · {product.stock} disponibles</p><button onClick={() => signedIn ? open(product) : onAdd(product, 1)}>Añadir al carrito</button></article>)}</div>}
    {selected && <div className="modal"><div className="card"><h3>Añadir {selected.name}</h3><label>Cantidad<input type="number" min="1" max={selected.stock} value={quantity} onChange={e => setQuantity(Number(e.target.value))} /></label><p className="muted">Máximo disponible: {selected.stock}</p><div className="row"><button className="secondary" onClick={() => setSelected(null)}>Cancelar</button><button onClick={() => { onAdd(selected, quantity); setSelected(null) }}>Confirmar cantidad</button></div></div></div>}
  </section>
}

function Cart({ cart, onRemove, onCheckout, signedIn }) {
  const total = cart.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0)
  return <section><h2>Mi carrito</h2>{!cart.length ? <p className="muted">Tu carrito está vacío.</p> : <><div className="list">{cart.map(item => <article key={item.id} className="line"><span><b>{item.name}</b><small>{currency.format(item.price)} × {item.quantity}</small></span><span>{currency.format(item.price * item.quantity)} <button className="link danger" onClick={() => onRemove(item.id)}>Quitar</button></span></article>)}</div><h3>Total: {currency.format(total)}</h3><button onClick={onCheckout}>{signedIn ? 'Confirmar pedido' : 'Acceder para confirmar'}</button></>}</section>
}

function AccessCard({ onAccess }) { return <section className="empty"><h2>Acceso requerido</h2><p>Inicia sesión para usar esta función.</p><button onClick={onAccess}>Acceder</button></section> }

function Orders({ admin }) {
  const [orders, setOrders] = useState([]); const [error, setError] = useState('')
  async function load() { const { data, error } = await supabase.from('fv_orders').select('id,status,total,created_at,fv_tickets(pickup_code),fv_profiles(display_name)').order('created_at', { ascending: false }); if (error) setError(error.message); else setOrders(data || []) }
  useEffect(() => { load() }, [])
  async function status(id, value) { const { error } = await supabase.rpc('fv_set_order_status', { p_order_id: id, p_status: value }); if (error) setError(error.message); else load() }
  return <section><h2>{admin ? 'Órdenes' : 'Mis pedidos'}</h2>{error && <p className="alert">{error}</p>}<button className="secondary" onClick={load}>Actualizar</button><div className="list">{orders.map(order => <article className="line" key={order.id}><span><b>Código: {order.fv_tickets?.pickup_code || '—'}</b><small>{new Date(order.created_at).toLocaleString('es-MX')} · {currency.format(order.total)}</small></span>{admin ? <select value={order.status} onChange={e => status(order.id, e.target.value)}>{['pendiente','preparando','listo','entregado','cancelado'].map(value => <option key={value}>{value}</option>)}</select> : <span className="pill">{order.status}</span>}</article>)}</div>{!orders.length && <p className="muted">No hay pedidos.</p>}</section>
}

function Support({ admin }) {
  const [conversations, setConversations] = useState([]); const [conversation, setConversation] = useState(null); const [messages, setMessages] = useState([]); const [text, setText] = useState(''); const [error, setError] = useState('')
  async function load(target = conversation) {
    try {
      let id = target
      if (admin) { const { data, error } = await supabase.from('fv_support_conversations').select('id,user_id,status,updated_at,fv_profiles(display_name)').order('updated_at', { ascending: false }); if (error) throw error; setConversations(data || []); id ||= data?.[0]?.id }
      else { const { data, error } = await supabase.rpc('fv_get_support_conversation'); if (error) throw error; id = data }
      setConversation(id || null)
      if (id) { const { data, error } = await supabase.from('fv_support_messages').select('id,sender_id,body,created_at').eq('conversation_id', id).order('created_at'); if (error) throw error; setMessages(data || []) }
    } catch (error) { setError(error.message) }
  }
  useEffect(() => { load() }, [])
  async function send(e) { e.preventDefault(); if (!text.trim() || !conversation) return; const { error } = await supabase.rpc('fv_send_support_message', { p_conversation_id: conversation, p_body: text.trim() }); if (error) setError(error.message); else { setText(''); load(conversation) } }
  return <section><h2>Soporte</h2>{admin && <select value={conversation || ''} onChange={e => load(e.target.value)}><option value="">Selecciona conversación</option>{conversations.map(c => <option key={c.id} value={c.id}>{c.fv_profiles?.display_name || 'Cliente'} · {c.status}</option>)}</select>}<button className="secondary" onClick={() => load()}>Actualizar</button>{error && <p className="alert">{error}</p>}<div className="chat">{messages.map(m => <p className="bubble" key={m.id}>{m.body}</p>)}{!messages.length && <p className="muted">Sin mensajes todavía.</p>}</div><form className="send" onSubmit={send}><input value={text} maxLength="2000" placeholder="Escribe tu mensaje" onChange={e => setText(e.target.value)} /><button>Enviar</button></form></section>
}

function Admin({ onChanged }) {
  const [products, setProducts] = useState([]); const [users, setUsers] = useState([]); const [error, setError] = useState('')
  async function load() { const [p, u] = await Promise.all([supabase.from('fv_products').select('id,name,stock,active').order('name'), supabase.from('fv_profiles').select('id,display_name,email,role,active').order('created_at')]); if (p.error || u.error) setError(p.error?.message || u.error?.message); else { setProducts(p.data || []); setUsers(u.data || []) } }
  useEffect(() => { load() }, [])
  async function stock(product) { const value = window.prompt(`Existencias para ${product.name}`, product.stock); if (value === null) return; const amount = Number(value); if (!Number.isInteger(amount) || amount < 0) return setError('Cantidad inválida.'); const { error } = await supabase.from('fv_products').update({ stock: amount }).eq('id', product.id); if (error) setError(error.message); else { load(); onChanged() } }
  async function toggleProduct(product) { const { error } = await supabase.from('fv_products').update({ active: !product.active }).eq('id', product.id); if (error) setError(error.message); else { load(); onChanged() } }
  async function toggleUser(user) { const { error } = await supabase.rpc('fv_admin_set_user_active', { p_user_id: user.id, p_active: !user.active }); if (error) setError(error.message); else load() }
  return <section><h2>Administración</h2>{error && <p className="alert">{error}</p>}<button className="secondary" onClick={load}>Actualizar</button><h3>Inventario</h3><div className="list">{products.map(p => <article className="line" key={p.id}><span><b>{p.name}</b><small>Stock: {p.stock}</small></span><span><button className="secondary" onClick={() => stock(p)}>Editar stock</button><button className="link" onClick={() => toggleProduct(p)}>{p.active ? 'Desactivar' : 'Activar'}</button></span></article>)}</div><h3>Usuarios</h3><div className="list">{users.map(u => <article className="line" key={u.id}><span><b>{u.display_name}</b><small>{u.email || 'Sin correo'} · {u.role}</small></span><button className="secondary" disabled={u.role === 'admin'} onClick={() => toggleUser(u)}>{u.active ? 'Desactivar' : 'Activar'}</button></article>)}</div></section>
}
