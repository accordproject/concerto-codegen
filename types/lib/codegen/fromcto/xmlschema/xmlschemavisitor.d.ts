export = XmlSchemaVisitor;
/**
 * Convert the contents of a ModelManager
 * to an XML Schema.
 * Set a fileWriter property (instance of FileWriter) on the parameters
 * object to control where the generated code is written to disk.
 *
 * @private
 * @class
 * @memberof module:concerto-codegen
 */
declare class XmlSchemaVisitor {
    /**
     * Visitor design pattern
     * @param {Object} thing - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @public
     */
    public visit(thing: any, parameters: any): any;
    /**
     * Visitor design pattern
     * @param {ModelManager} modelManager - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitModelManager;
    /**
     * Visitor design pattern
     * @param {ModelFile} modelFile - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitModelFile;
    /**
     * Visitor design pattern
     * @param {ClassDeclaration} classDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitEnumDeclaration;
    /**
     * Visitor design pattern
     * @param {MapDeclaration} mapDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitMapDeclaration;
    /**
     * Visitor design pattern
     * @param {ClassDeclaration} classDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitClassDeclaration;
    /**
     * Visitor design pattern
     * @param {Field} field - the object being visited
     * @param {Object} parameters  - the parameter
     * @param {boolean} [isOptional] - whether the property is optional, defaults to field.isOptional()
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitField;
    /**
     * Visitor design pattern
     * @param {EnumValueDeclaration} enumValueDeclaration - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitEnumValueDeclaration;
    /**
     * Visitor design pattern
     * @param {Relationship} relationship - the object being visited
     * @param {Object} parameters  - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitRelationship;
    /**
     * Returns the minOccurs and maxOccurs attributes for the element of a property.
     * Optional properties may be omitted, so they always have minOccurs="0".
     * @param {Property} property - the field or relationship
     * @param {boolean} isOptional - whether the property is optional
     * @returns {string} the occurrence attributes, or an empty string to use the XSD defaults
     * @private
     */
    private toOccurs;
    /**
     * The names of elements in XSD must conform to https://www.w3.org/TR/REC-xml/#NT-Name
     * For example, you cannot use a $ in an NCName.
     * @param {string} name the name to convert to a valid NCName
     * @returns {string} a valid XSD NCName
     */
    toXsName(name: string): string;
    /**
     * Converts a Concerto type to a XML Schema type. Primitive types are converted
     * everything else is passed through unchanged.
     * @param {string} type  - the fully qualified concerto type name
     * @param {MapDeclaration} [mapDeclaration]  - the MapDeclaration used to resolve a type that is not fully qualified
     * @return {string} the corresponding type in XML Schema
     * @private
     */
    private toXsType;
}
