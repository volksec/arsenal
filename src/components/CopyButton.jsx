import { useState } from 'react'
import { Copy, Check } from 'lucide-react'
import { copyToClipboard } from '../lib/utils.js'

export default function CopyButton({ value, label = 'Copiar', className = '' }) {
  const [done, setDone] = useState(false)

  async function handleClick() {
    await copyToClipboard(value)
    setDone(true)
    setTimeout(() => setDone(false), 1400)
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={'btn-ghost text-xs ' + className}
      aria-label={label}
    >
      {done ? <Check size={14} className="text-cyber-success" /> : <Copy size={14} />}
      <span>{done ? 'Copiado' : label}</span>
    </button>
  )
}
