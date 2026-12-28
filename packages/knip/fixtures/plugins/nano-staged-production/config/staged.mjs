import config from '@1stg/nano-staged';

export default { ...config, '*.md': 'prettier --write' };
