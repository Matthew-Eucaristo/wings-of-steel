import { bakeRig } from './rigRecipe.js';

self.onmessage = ({ data }) => {
  const { recipe, transfer } = bakeRig(data);
  self.postMessage(recipe, transfer);
};
