import { Title } from '@solidjs/meta';
import { Loading } from 'solid-js';
import { Router } from './router';
import './App.css';

export default function App() {
  return (
    <Router>
      {(props) => (
        <>
          <Title>Umamusume — implant logs</Title>
          <Loading fallback={<div class="p-8 text-sm text-muted-foreground">Loading…</div>}>
            {props.children}
          </Loading>
        </>
      )}
    </Router>
  );
}
