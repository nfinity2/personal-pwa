import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'
import { startServiceWorker } from './lib/pwa'

startServiceWorker()
mount(App, { target: document.getElementById('app')! })
