import { useState, type FormEvent } from 'react'
import { Modal } from './Modal'

interface Props {
  // Checks the password with the server; rejects with an Error whose message is shown to the user
  onVerify: (password: string) => Promise<void>
  onVerified: (password: string) => void
  onClose: () => void
}

// Asks for the shared edit password before the edit dialog opens. Using the tool itself needs no password.
export function PasswordDialog({ onVerify, onVerified, onClose }: Props) {
  const [password, setPassword] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (password === '' || checking) return
    setChecking(true)
    setError(null)
    try {
      await onVerify(password)
      onVerified(password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Controleren mislukt.')
      setChecking(false)
    }
  }

  return (
    <Modal title="Wachtwoord voor het corrigeren" onEscape={checking ? undefined : onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col">
        <div className="px-6 pb-4">
          <p className="text-sm text-gray-600 mb-4">
            Voer het bewerkingswachtwoord in om cijfersystemen te corrigeren. U ontvangt dit wachtwoord van de
            beheerder. Voor het gebruik van de tool zelf is geen wachtwoord nodig.
          </p>
          <label htmlFor="edit-password" className="block text-sm font-medium text-gray-700 mb-1">
            Bewerkingswachtwoord
          </label>
          <input
            id="edit-password"
            type="password"
            autoComplete="off"
            autoFocus
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-amber-400"
          />
          {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        </div>
        <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={checking}
            className="px-4 py-2 rounded-md border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Annuleer
          </button>
          <button
            type="submit"
            disabled={password === '' || checking}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors
              ${password === '' || checking
                ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                : 'bg-amber-400 text-black hover:bg-yellow-500 cursor-pointer'}`}
          >
            {checking ? 'Controleren…' : 'Doorgaan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
