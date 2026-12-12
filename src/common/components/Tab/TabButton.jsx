import clsx from 'clsx';
import styles from './Tab.module.scss';


const TabButton = ({ children, active, className = "", ...props }) => {
    return (
      <button
        type="button"
        role="tab"
        aria-selected={!!active}
        className={clsx(styles.tabButton, active ? styles.tabButton_active : styles.tabButton_inactive, className)}
        {...props}
      >
        {children}
      </button>
    );
  };
  
  export default TabButton;
  