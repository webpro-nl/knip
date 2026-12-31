import basket from './basket.ts';
import { kitchen, loadGrains } from './kitchen.ts';
import getBerries, { crack, shell } from './pantry.ts';

console.log(basket.fruits.apple, basket.carrot, getBerries().cherry, crack(1), shell(2), kitchen, loadGrains());
