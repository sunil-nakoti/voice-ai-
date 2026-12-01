// This plugin modifies the toJSON transform for any schema it's applied to.
// 1. It creates a virtual 'id' property that is a string representation of the '_id' field.
// 2. It removes the '_id' and '__v' properties from the resulting JSON object.

const toJSON = (schema) => {
  schema.set('toJSON', {
    transform: (document, returnedObject) => {
      returnedObject.id = returnedObject._id.toString();
      delete returnedObject._id;
      delete returnedObject.__v;
    }
  });
};

module.exports = toJSON;
