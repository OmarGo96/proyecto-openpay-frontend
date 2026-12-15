import {definePreset} from '@primeng/themes';
import Aura from '@primeng/themes/aura';

export const GripsTheme = definePreset(Aura, {
    semantic: {
        primary: {
            50: '#EEF1F6',
            100: '#D6DCE6',
            200: '#AAB5C7',
            300: '#7B8BA3',
            400: '#4A5E7C',
            500: '#2A405E',
            600: '#1C2F49',
            700: '#132034',
            800: '#0E1828',
            900: '#0B1320',
            950: '#070D16'
        },
        colorScheme: {
            light: {
                primary: {
                    color: '#132034',
                    inverseColor: '#ffffff',
                    hoverColor: '#0B1320',
                    activeColor: '#070D16'
                }
            }
        }
    }
});
