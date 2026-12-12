import { createGlobalStyle } from 'styled-components';

const GlobalStyle = createGlobalStyle`
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }

  body {
    font-family: var(--font-ui);
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    background-color: var(--color-bg);
    color: var(--color-text);
    line-height: 1.6;
    transition: background-color 0.2s ease, color 0.2s ease;
  }

  html, body {
    height: 100%;
  }

  #root {
    height: 100%;
  }

  a {
    text-decoration: none;
    color: var(--color-link);
  }

  button, input, select, textarea {
    font-family: inherit;
  }

  button {
    cursor: pointer;
  }

  :focus-visible {
    outline: 2px solid var(--color-teal-dark);
    outline-offset: 2px;
  }

  ::selection {
    background: var(--color-teal-dark);
    color: #fff;
  }
`;

export default GlobalStyle; 