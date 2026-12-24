import { createMemoryRepo } from '../src/repo/memory.js';
import { apiSuite } from './contract.js';

apiSuite('memory', async () => createMemoryRepo());
