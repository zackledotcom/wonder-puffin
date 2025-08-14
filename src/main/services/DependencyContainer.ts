class DependencyContainer {
    isInitialized = false;
    get(service: string): any {
        return null;
    }
}

export const dependencyContainer = new DependencyContainer();
