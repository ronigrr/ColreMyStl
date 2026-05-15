import './styles/app.css'

export default function App() {
  return (
    <div className="app">
      <header className="app-header">
        <button>Upload STL</button>
        <div className="header-right">
          <button>⚙ API Key</button>
          <button>Export 3MF</button>
        </div>
      </header>
      <main className="app-body">
        <div className="viewport-area" />
        <aside className="sidebar" />
      </main>
    </div>
  )
}
