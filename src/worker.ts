import { optimize, type Params } from './model';
self.onmessage = (event: MessageEvent<Params>) => self.postMessage(optimize(event.data));
